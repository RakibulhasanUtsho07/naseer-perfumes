import { createServer } from "node:http";

import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createDatabasePool } from "./db/pool.js";
import { createLogger } from "./observability/logger.js";

const config = loadConfig();
if (config.ADMIN_BOOTSTRAP_ENABLED === "true") {
  throw new Error("ADMIN_BOOTSTRAP_ENABLED is only valid for the one-time admin:bootstrap command, never the API server.");
}
const logger = createLogger(config.LOG_LEVEL);
const database = createDatabasePool(config, logger);
const server = createServer(createApp({ config, database, logger }));

server.requestTimeout = 15_000;
server.headersTimeout = 20_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 100;

server.listen(config.PORT, () => {
  logger.info({
    port: config.PORT,
    environment: config.NODE_ENV,
    sslMode: config.DATABASE_SSL_MODE,
    corsOriginCount: config.CORS_ORIGINS.length,
  }, "api_server_started");
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "api_server_shutdown_started");

  const forceExit = setTimeout(() => {
    logger.error({ signal }, "api_server_shutdown_timeout");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async (error) => {
    if (error) {
      logger.error({ errorName: error.name }, "api_server_close_failed");
      process.exitCode = 1;
    }
    try {
      await database.end();
      logger.info({ signal }, "api_server_shutdown_complete");
    } catch (shutdownError) {
      logger.error({
        errorName: shutdownError instanceof Error ? shutdownError.name : "UnknownError",
      }, "database_pool_shutdown_failed");
      process.exitCode = 1;
    } finally {
      clearTimeout(forceExit);
    }
  });
}

process.on("SIGINT", () => { void shutdown("SIGINT"); });
process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
