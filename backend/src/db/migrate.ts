import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";

const MIGRATION_LOCK_ID = 73_914_202;

type AppliedMigration = { name: string; checksum: string };

export async function runMigrations(
  pool: Pool,
  migrationsDirectory = path.resolve(process.cwd(), "migrations"),
): Promise<string[]> {
  const client = await pool.connect();
  const appliedNow: string[] = [];

  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const names = (await readdir(migrationsDirectory))
      .filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name))
      .sort();

    for (const name of names) {
      const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const existing = await client.query<AppliedMigration>(
        "SELECT name, checksum FROM schema_migrations WHERE name = $1",
        [name],
      );

      if (existing.rows.length > 0) {
        if (existing.rows[0]?.checksum !== checksum) {
          throw new Error(`Applied migration checksum changed: ${name}`);
        }
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [name, checksum]);
        await client.query("COMMIT");
        appliedNow.push(name);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }

    return appliedNow;
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]);
    } finally {
      client.release();
    }
  }
}

async function main(): Promise<void> {
  const [{ loadConfig }, { createLogger }, { createDatabasePool }] = await Promise.all([
    import("../config/env.js"),
    import("../observability/logger.js"),
    import("./pool.js"),
  ]);
  const config = loadConfig();
  const logger = createLogger(config.LOG_LEVEL);
  const pool = createDatabasePool(config, logger);

  try {
    const migrations = await runMigrations(pool);
    logger.info({ migrationCount: migrations.length, migrations: migrations.join(",") }, "database_migrations_complete");
  } catch (error) {
    logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "database_migration_failed");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main();
}
