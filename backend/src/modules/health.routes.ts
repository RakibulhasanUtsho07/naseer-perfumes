import { Router } from "express";
import type { Pool } from "pg";

export function createHealthRouter(database: Pick<Pool, "query">): Router {
  const router = Router();

  router.get("/live", (_request, response) => {
    response.status(200).json({ data: { status: "live", service: "naseer-perfumes-api" } });
  });

  router.get("/ready", async (_request, response) => {
    try {
      await database.query("SELECT 1");
      response.status(200).json({ data: { status: "ready", dependencies: { database: "ready" } } });
    } catch {
      response.status(503).json({
        error: {
          code: "DEPENDENCY_NOT_READY",
          message: "The database is not ready.",
          requestId: response.locals.requestId,
        },
      });
    }
  });

  return router;
}
