import { Pool } from "pg";
import type { AppConfig } from "../config/env.js";
import type { Logger } from "../observability/logger.js";

export function createDatabasePool(config: AppConfig, logger: Logger): Pool {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    query_timeout: 12_000,
    application_name: "naseer-perfumes-api",
    ssl: config.DATABASE_SSL_MODE === "verify-full" ? { rejectUnauthorized: true } : false,
  });

  pool.on("error", (error) => {
    logger.error({
      errorName: error.name,
      errorCode: (error as NodeJS.ErrnoException).code ?? "UNKNOWN",
    }, "postgres_idle_client_error");
  });

  return pool;
}
