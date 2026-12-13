import { fileURLToPath } from "node:url";
import path from "node:path";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { hashPassword } from "../auth/auth.security.js";
import type { Logger } from "../../observability/logger.js";

type Database = Pick<Pool, "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

const OWNER_BOOTSTRAP_LOCK = 73_914_208;

export async function bootstrapInitialOwner(
  database: Database,
  input: { username: string; email: string; password: string },
): Promise<{ id: string; username: string; email: string; role: "owner" }> {
  const username = input.username.trim().toLowerCase();
  const email = input.email.trim().toLowerCase();

  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(username)) {
    throw new Error("Bootstrap username must be 3–80 lowercase letters, numbers, dots, underscores or hyphens.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Bootstrap email is invalid.");
  }
  if (input.password.length < 16 || input.password.length > 128) {
    throw new Error("Bootstrap password must contain 16–128 characters.");
  }

  const passwordHash = await hashPassword(input.password);
  const client = await database.connect() as Transaction;

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1::BIGINT)", [OWNER_BOOTSTRAP_LOCK]);

    const existing = await client.query<{ total: string } & QueryResultRow>(
      "SELECT COUNT(*)::TEXT AS total FROM admin_users",
    );
    if (Number(existing.rows[0]?.total ?? "0") !== 0) {
      throw new Error("Owner bootstrap is permanently closed because an admin account already exists.");
    }

    const inserted = await client.query<{
      id: string;
      username: string;
      email: string;
    } & QueryResultRow>(
      "INSERT INTO admin_users (username, email, password_hash, role) " +
      "VALUES ($1, $2, $3, 'owner') RETURNING id, username, email",
      [username, email, passwordHash],
    );
    const owner = inserted.rows[0];
    if (!owner) throw new Error("Database did not return the new owner account.");

    await client.query(
      "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id) " +
      "VALUES ($1, 'owner_bootstrapped', 'admin_user', $1)",
      [owner.id],
    );
    await client.query("COMMIT");

    return { ...owner, role: "owner" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function main(): Promise<void> {
  const [{ loadConfig }, { createDatabasePool }, { createLogger }] = await Promise.all([
    import("../../config/env.js"),
    import("../../db/pool.js"),
    import("../../observability/logger.js"),
  ]);

  const config = loadConfig();
  const logger: Logger = createLogger(config.LOG_LEVEL);
  if (config.ADMIN_BOOTSTRAP_ENABLED !== "true") {
    throw new Error("Set ADMIN_BOOTSTRAP_ENABLED=true only for this one-time command.");
  }
  if (!config.ADMIN_BOOTSTRAP_USERNAME || !config.ADMIN_BOOTSTRAP_EMAIL || !config.ADMIN_BOOTSTRAP_PASSWORD) {
    throw new Error("Bootstrap username, email and password are required.");
  }

  const database = createDatabasePool(config, logger);
  try {
    const owner = await bootstrapInitialOwner(database, {
      username: config.ADMIN_BOOTSTRAP_USERNAME,
      email: config.ADMIN_BOOTSTRAP_EMAIL,
      password: config.ADMIN_BOOTSTRAP_PASSWORD,
    });
    logger.info({ adminId: owner.id, role: owner.role }, "initial_owner_bootstrapped");
    process.stdout.write("Initial Owner account created. Disable ADMIN_BOOTSTRAP_ENABLED and remove the bootstrap password now.\n");
  } catch (error) {
    logger.error(
      { errorName: error instanceof Error ? error.name : "UnknownError" },
      "initial_owner_bootstrap_failed",
    );
    process.exitCode = 1;
  } finally {
    await database.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main();
}
