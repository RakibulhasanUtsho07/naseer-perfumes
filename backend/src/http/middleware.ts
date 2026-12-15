import { createHash, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Pool } from "pg";

import type { AppConfig } from "../config/env.js";
import type { Logger } from "../observability/logger.js";
import { ApiError } from "./errors.js";

type RateLimitRow = { request_count: number; reset_seconds: number };

export function createRequestContext(logger: Logger): RequestHandler {
  return (request, response, next) => {
    const candidate = request.header("x-request-id");
    const requestId = candidate && /^[a-zA-Z0-9._:-]{1,64}$/.test(candidate) ? candidate : randomUUID();
    const started = performance.now();

    response.locals.requestId = requestId;
    response.setHeader("X-Request-Id", requestId);
    response.on("finish", () => {
      logger.info({
        requestId,
        method: request.method,
        path: request.path,
        statusCode: response.statusCode,
        durationMs: Math.max(0, Math.round(performance.now() - started)),
      }, "http_request");
    });
    next();
  };
}

export function createCorsMiddleware(config: AppConfig): RequestHandler {
  const allowed = new Set(config.CORS_ORIGINS);

  return (request, response, next) => {
    const origin = request.header("origin");
    if (!origin) {
      if (request.method === "OPTIONS") {
        next(new ApiError(403, "CORS_ORIGIN_REQUIRED", "An allowed Origin header is required."));
        return;
      }
      next();
      return;
    }
    if (!allowed.has(origin)) {
      next(new ApiError(403, "ORIGIN_NOT_ALLOWED", "This browser origin is not allowed."));
      return;
    }

    response.vary("Origin");
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Image-Alt-En,X-Image-Alt-Bn,X-Request-Id,Idempotency-Key,X-Cart-Token,X-Refresh-Request,X-Admin-Refresh-Request,X-Order-Token");
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Access-Control-Max-Age", "600");

    if (request.method === "OPTIONS") {
      response.status(204).end();
      return;
    }
    next();
  };
}

export function createDatabaseRateLimiter(
  database: Pick<Pool, "query">,
  config: AppConfig,
): RequestHandler {
  let callsSinceCleanup = 0;

  return async (request, response, next) => {
    const address = request.ip || request.socket.remoteAddress || "unknown";
    const key = createHash("sha256").update(address).digest("hex");

    try {
      const result = await database.query<RateLimitRow>(`
        INSERT INTO api_rate_limit_buckets (bucket_key, window_started_at, request_count)
        VALUES ($1, NOW(), 1)
        ON CONFLICT (bucket_key) DO UPDATE
        SET
          window_started_at = CASE
            WHEN api_rate_limit_buckets.window_started_at
              <= NOW() - ($2::double precision * INTERVAL '1 millisecond')
            THEN NOW()
            ELSE api_rate_limit_buckets.window_started_at
          END,
          request_count = CASE
            WHEN api_rate_limit_buckets.window_started_at
              <= NOW() - ($2::double precision * INTERVAL '1 millisecond')
            THEN 1
            ELSE api_rate_limit_buckets.request_count + 1
          END
        RETURNING
          request_count,
          GREATEST(1, CEIL(EXTRACT(EPOCH FROM (
            window_started_at + ($2::double precision * INTERVAL '1 millisecond') - NOW()
          ))))::INT AS reset_seconds
      `, [key, config.RATE_LIMIT_WINDOW_MS]);

      const row = result.rows[0];
      if (!row) throw new Error("Rate-limit store returned no row.");

      response.setHeader("RateLimit-Limit", config.RATE_LIMIT_MAX);
      response.setHeader("RateLimit-Remaining", Math.max(0, config.RATE_LIMIT_MAX - row.request_count));
      response.setHeader("RateLimit-Reset", row.reset_seconds);

      callsSinceCleanup += 1;
      if (callsSinceCleanup % 1_000 === 0) {
        void database.query("DELETE FROM api_rate_limit_buckets WHERE window_started_at < NOW() - INTERVAL '48 hours'")
          .catch(() => undefined);
      }

      if (row.request_count > config.RATE_LIMIT_MAX) {
        response.setHeader("Retry-After", row.reset_seconds);
        response.status(429).json({
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests. Please try again shortly.",
            requestId: response.locals.requestId,
          },
        });
        return;
      }
      next();
    } catch {
      next(new ApiError(503, "RATE_LIMIT_STORE_UNAVAILABLE", "The API is temporarily unavailable."));
    }
  };
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _request, response, _next) => {
    const requestId = String(response.locals.requestId ?? "unknown");
    let statusCode = 500;
    let code = "INTERNAL_SERVER_ERROR";
    let message = "An unexpected error occurred.";
    let details: unknown;

    if (error instanceof ApiError) {
      statusCode = error.statusCode;
      code = error.code;
      message = error.message;
      details = error.details;
    } else if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed") {
      statusCode = 400;
      code = "INVALID_JSON";
      message = "The request body contains invalid JSON.";
    } else if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
      statusCode = 413;
      code = "PAYLOAD_TOO_LARGE";
      message = "The request body is too large.";
    }

    const fields = {
      requestId,
      statusCode,
      code,
      errorName: error instanceof Error ? error.name : "UnknownError",
    };
    if (statusCode >= 500) logger.error(fields, "request_failed");
    else logger.warn(fields, "request_rejected");

    if (response.headersSent) return;
    response.status(statusCode).json({
      error: {
        code,
        message,
        requestId,
        ...(details === undefined ? {} : { details }),
      },
    });
  };
}

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(new ApiError(404, "ROUTE_NOT_FOUND", `No route exists for ${request.method} ${request.path}.`));
};
