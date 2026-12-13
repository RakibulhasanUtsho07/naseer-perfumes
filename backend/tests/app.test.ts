import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import test from "node:test";
import type { Pool, QueryResult, QueryResultRow } from "pg";

import { createApp } from "../src/app.js";
import { parseConfig } from "../src/config/env.js";
import { createLogger } from "../src/observability/logger.js";

type RecordedQuery = { sql: string; values: unknown[] };

class FakeDatabase {
  public readonly calls: RecordedQuery[] = [];
  private rateCount = 0;
  public failReadiness = false;

  async query<R extends QueryResultRow = QueryResultRow>(
    sql: string,
    values: unknown[] = [],
  ): Promise<QueryResult<R>> {
    this.calls.push({ sql, values });

    let rows: unknown[] = [];
    if (sql.includes("INSERT INTO api_rate_limit_buckets")) {
      this.rateCount += 1;
      rows = [{ request_count: this.rateCount, reset_seconds: 60 }];
    } else if (sql.trim() === "SELECT 1") {
      if (this.failReadiness) throw new Error("database unavailable");
      rows = [{ "?column?": 1 }];
    } else if (sql.includes("COUNT(DISTINCT p.id)")) {
      rows = [{ total: "0" }];
    } else if (sql.includes("FROM categories c")) {
      rows = [];
    } else if (sql.includes("FROM products p")) {
      rows = [];
    }

    return {
      rows: rows as R[],
      command: "SELECT",
      rowCount: rows.length,
      oid: 0,
      fields: [],
    } as QueryResult<R>;
  }
}

const testConfig = (rateLimitMax = 120) => parseConfig({
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://naseer_app:local-password@localhost:5432/naseer_perfumes",
  DATABASE_SSL_MODE: "disable",
  AUTH_ACCESS_TOKEN_SECRET: "test-only-access-secret-with-more-than-thirty-two-characters",
  OTP_HASH_SECRET: "test-only-otp-secret-with-more-than-thirty-two-characters",
  CORS_ORIGINS: "http://localhost:3000",
  RATE_LIMIT_MAX: String(rateLimitMax),
});

async function startTestServer(app: ReturnType<typeof createApp>): Promise<{
  server: Server;
  baseUrl: string;
}> {
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind to a TCP port.");
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function withServer(
  callback: (baseUrl: string, database: FakeDatabase) => Promise<void>,
  rateLimitMax = 120,
): Promise<void> {
  const database = new FakeDatabase();
  const app = createApp({
    config: testConfig(rateLimitMax),
    database: database as unknown as Pick<Pool, "query" | "connect">,
    logger: createLogger("silent"),
  });
  const { server, baseUrl } = await startTestServer(app);
  try {
    await callback(baseUrl, database);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
  }
}

test("liveness stays available without querying PostgreSQL", async () => {
  await withServer(async (baseUrl, database) => {
    const response = await fetch(`${baseUrl}/health/live`);
    assert.equal(response.status, 200);
    assert.equal((await response.json() as { data: { status: string } }).data.status, "live");
    assert.equal(database.calls.length, 0);
  });
});

test("readiness checks the database and returns 503 if it is down", async () => {
  await withServer(async (baseUrl, database) => {
    database.failReadiness = true;
    const response = await fetch(`${baseUrl}/health/ready`);
    assert.equal(response.status, 503);
    assert.equal((await response.json() as { error: { code: string } }).error.code, "DEPENDENCY_NOT_READY");
  });
});

test("allowed CORS preflight receives explicit headers", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/products`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(response.headers.get("access-control-allow-credentials"), "true");
    assert.match(response.headers.get("access-control-allow-methods") ?? "", /GET/);
    assert.match(response.headers.get("access-control-allow-headers") ?? "", /X-Refresh-Request/);
  });
});

test("disallowed browser origins are rejected", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/products`, {
      method: "OPTIONS",
      headers: { Origin: "https://attacker.example", "Access-Control-Request-Method": "GET" },
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json() as { error: { code: string } }).error.code, "ORIGIN_NOT_ALLOWED");
  });
});

test("catalogue returns a stable paginated response when no products are published", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/products?page=1&limit=12`);
    assert.equal(response.status, 200);
    const payload = await response.json() as { data: unknown[]; meta: { totalItems: number; page: number } };
    assert.deepEqual(payload.data, []);
    assert.equal(payload.meta.totalItems, 0);
    assert.equal(payload.meta.page, 1);
  });
});

test("invalid catalogue filters are rejected before catalogue queries run", async () => {
  await withServer(async (baseUrl, database) => {
    const response = await fetch(`${baseUrl}/api/v1/products?page=0&limit=500`);
    assert.equal(response.status, 400);
    const payload = await response.json() as { error: { code: string; details: { fields: unknown[] } } };
    assert.equal(payload.error.code, "BAD_REQUEST");
    assert.ok(payload.error.details.fields.length >= 2);
    assert.equal(database.calls.some((call) => call.sql.includes("COUNT(DISTINCT p.id)")), false);
  });
});

test("search text is passed as a bound SQL parameter", async () => {
  await withServer(async (baseUrl, database) => {
    const search = "amber' OR 1=1 --";
    const response = await fetch(`${baseUrl}/api/v1/products?q=${encodeURIComponent(search)}`);
    assert.equal(response.status, 200);
    const query = database.calls.find((call) => call.sql.includes("COUNT(DISTINCT p.id)"));
    assert.ok(query);
    assert.equal(query.sql.includes(search), false);
    assert.ok(query.values.includes(`%${search}%`));
  });
});

test("unknown routes return a consistent error envelope with a request id", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/unknown-route`);
    assert.equal(response.status, 404);
    const payload = await response.json() as { error: { code: string; requestId: string } };
    assert.equal(payload.error.code, "ROUTE_NOT_FOUND");
    assert.ok(payload.error.requestId.length > 10);
    assert.equal(response.headers.get("x-request-id"), payload.error.requestId);
  });
});

test("malformed JSON and oversized payloads are rejected", async () => {
  await withServer(async (baseUrl) => {
    const malformed = await fetch(`${baseUrl}/api/v1/unknown`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json() as { error: { code: string } }).error.code, "INVALID_JSON");

    const oversized = await fetch(`${baseUrl}/api/v1/unknown`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(40_000) }),
    });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json() as { error: { code: string } }).error.code, "PAYLOAD_TOO_LARGE");
  });
});

test("PostgreSQL-backed rate limit rejects requests above the configured threshold", async () => {
  await withServer(async (baseUrl) => {
    const first = await fetch(`${baseUrl}/api/v1`);
    const second = await fetch(`${baseUrl}/api/v1`);
    assert.equal(first.status, 200);
    assert.equal(second.status, 429);
    assert.equal(second.headers.get("retry-after"), "60");
    assert.equal((await second.json() as { error: { code: string } }).error.code, "RATE_LIMIT_EXCEEDED");
  }, 1);
});

test("OTP requests fail closed when no delivery provider is configured", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/auth/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destination: "qa@example.test", purpose: "verify_email" }),
    });
    assert.equal(response.status, 503);
    const payload = await response.json() as { error: { code: string } };
    assert.equal(payload.error.code, "OTP_DELIVERY_NOT_CONFIGURED");
  });
});

test("security headers are present and Express fingerprinting is disabled", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/health/live`);
    assert.ok(response.headers.get("x-content-type-options"));
    assert.ok(response.headers.get("x-frame-options"));
    assert.equal(response.headers.get("x-powered-by"), null);
  });
});
