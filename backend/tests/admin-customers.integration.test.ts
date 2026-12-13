import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { QueryResultRow } from "pg";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { createDatabasePool } from "../src/db/pool.js";
import { runMigrations } from "../src/db/migrate.js";
import { createLogger } from "../src/observability/logger.js";
import { hashPassword } from "../src/modules/auth/auth.security.js";
import { bootstrapInitialOwner } from "../src/modules/admin/bootstrap.js";

test("Owner/Manager customer management lists safe data and revokes sessions on block", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const managerUsername = "qa-customer-manager-" + suffix;
  const managerEmail = managerUsername + "@example.test";
  const managerPassword = ["QA", "customer", "manager", suffix, "2026"].join("-");
  const ownerUsername = "qa-customer-owner-" + suffix;
  const ownerEmail = ownerUsername + "@example.test";
  const ownerPassword = ["QA", "customer", "owner", suffix, "2026"].join("-");
  const server = createServer(createApp({ config, database, logger }));
  const cleanup = {
    ownerId: undefined as string | undefined,
    managerId: undefined as string | undefined,
    customerIds: [] as string[],
    sessionIds: [] as string[],
  };

  context.after(async () => {
    if (cleanup.customerIds.length) {
      await database.query("DELETE FROM admin_audit_logs WHERE resource_id = ANY($1::UUID[])", [cleanup.customerIds]);
      await database.query("DELETE FROM customer_sessions WHERE customer_id = ANY($1::UUID[])", [cleanup.customerIds]);
      await database.query("DELETE FROM customers WHERE id = ANY($1::UUID[])", [cleanup.customerIds]);
    }
    const admins = [cleanup.ownerId, cleanup.managerId].filter((value): value is string => Boolean(value));
    if (admins.length) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = ANY($1::UUID[])", [admins]);
      await database.query("DELETE FROM admin_users WHERE id = ANY($1::UUID[])", [admins]);
    }
    await database.query("DELETE FROM api_rate_limit_buckets");
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);
  const owner = await bootstrapInitialOwner(database, {
    username: ownerUsername, email: ownerEmail, password: ownerPassword,
  });
  cleanup.ownerId = owner.id;

  const managerHash = await hashPassword(managerPassword);
  const manager = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO admin_users (username, email, password_hash, role) VALUES ($1, $2, $3, 'manager') RETURNING id",
    [managerUsername, managerEmail, managerHash],
  );
  cleanup.managerId = manager.rows[0]?.id;
  assert.ok(cleanup.managerId);

  const verified = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO customers (full_name, email, password_hash, status, email_verified_at) " +
    "VALUES ($1, $2, $3, 'active', NOW()) RETURNING id",
    ["QA Verified Customer " + suffix, "verified-" + suffix + "@example.test", "scrypt$not-a-real-login-hash"],
  );
  const verifiedId = verified.rows[0]?.id;
  assert.ok(verifiedId);
  cleanup.customerIds.push(verifiedId);

  const pending = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO customers (full_name, email, status) VALUES ($1, $2, 'pending_verification') RETURNING id",
    ["QA Pending Customer " + suffix, "pending-" + suffix + "@example.test"],
  );
  const pendingId = pending.rows[0]?.id;
  assert.ok(pendingId);
  cleanup.customerIds.push(pendingId);

  const activeSessions = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO customer_sessions (customer_id, refresh_token_hash, expires_at) " +
    "VALUES ($1, $2, NOW() + INTERVAL '30 days'), ($1, $3, NOW() + INTERVAL '30 days') RETURNING id",
    [verifiedId, "qa-session-a-" + suffix, "qa-session-b-" + suffix],
  );
  cleanup.sessionIds.push(...activeSessions.rows.map((row) => row.id));
  const customerAccessToken = await import("../src/modules/auth/auth.security.js").then(({ createAccessToken }) =>
    createAccessToken({ customerId: verifiedId, sessionId: activeSessions.rows[0]!.id }, config.AUTH_ACCESS_TOKEN_SECRET),
  );

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Admin customer test server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const jsonHeaders = { "Content-Type": "application/json" };

  const unauthorized = await fetch(base + "/api/v1/admin/customers");
  assert.equal(unauthorized.status, 401);

  const login = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST", headers: jsonHeaders,
    body: JSON.stringify({ identifier: managerEmail, password: managerPassword }),
  });
  assert.equal(login.status, 200);
  const loginPayload = await login.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(loginPayload.data.admin.role, "manager");
  const auth = { Authorization: "Bearer " + loginPayload.data.accessToken };

  const list = await fetch(base + "/api/v1/admin/customers?status=active&search=verified-" + suffix, { headers: auth });
  assert.equal(list.status, 200);
  const listPayload = await list.json() as {
    data: { customers: Array<Record<string, unknown> & { id: string; status: string }>; pagination: { total: number } };
  };
  assert.equal(listPayload.data.pagination.total, 1);
  assert.equal(listPayload.data.customers[0]?.id, verifiedId);
  assert.equal(listPayload.data.customers[0]?.status, "active");
  assert.equal("password_hash" in (listPayload.data.customers[0] ?? {}), false);
  assert.equal("passwordHash" in (listPayload.data.customers[0] ?? {}), false);

  const detail = await fetch(base + "/api/v1/admin/customers/" + verifiedId, { headers: auth });
  assert.equal(detail.status, 200);
  const detailPayload = await detail.json() as { data: { customer: { id: string; email: string; orderCount: number } } };
  assert.equal(detailPayload.data.customer.id, verifiedId);
  assert.equal(detailPayload.data.customer.orderCount, 0);

  const activateUnverified = await fetch(base + "/api/v1/admin/customers/" + pendingId + "/status", {
    method: "PATCH", headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ status: "active" }),
  });
  assert.equal(activateUnverified.status, 409);
  const pendingStill = await database.query<{ status: string } & QueryResultRow>(
    "SELECT status::TEXT AS status FROM customers WHERE id = $1", [pendingId],
  );
  assert.equal(pendingStill.rows[0]?.status, "pending_verification");

  const block = await fetch(base + "/api/v1/admin/customers/" + verifiedId + "/status", {
    method: "PATCH", headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ status: "blocked" }),
  });
  assert.equal(block.status, 200);
  const blockPayload = await block.json() as { data: { status: string; changed: boolean; revokedSessions: number } };
  assert.equal(blockPayload.data.status, "blocked");
  assert.equal(blockPayload.data.changed, true);
  assert.equal(blockPayload.data.revokedSessions, 2);

  const activeSessionCount = await database.query<{ count: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM customer_sessions WHERE customer_id = $1 AND revoked_at IS NULL",
    [verifiedId],
  );
  assert.equal(activeSessionCount.rows[0]?.count, 0);

  const revokedAccess = await fetch(base + "/api/v1/account/addresses", {
    headers: { Authorization: "Bearer " + customerAccessToken },
  });
  assert.equal(revokedAccess.status, 401);

  const noOpBlock = await fetch(base + "/api/v1/admin/customers/" + verifiedId + "/status", {
    method: "PATCH", headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ status: "blocked" }),
  });
  assert.equal(noOpBlock.status, 200);
  const noOpPayload = await noOpBlock.json() as { data: { changed: boolean; revokedSessions: number } };
  assert.equal(noOpPayload.data.changed, false);
  assert.equal(noOpPayload.data.revokedSessions, 0);

  const unblock = await fetch(base + "/api/v1/admin/customers/" + verifiedId + "/status", {
    method: "PATCH", headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ status: "active" }),
  });
  assert.equal(unblock.status, 200);
  const unblockPayload = await unblock.json() as { data: { status: string; changed: boolean } };
  assert.equal(unblockPayload.data.status, "active");
  assert.equal(unblockPayload.data.changed, true);

  const audit = await database.query<{ count: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM admin_audit_logs WHERE resource_id = $1 AND resource_type = 'customer'",
    [verifiedId],
  );
  assert.equal(audit.rows[0]?.count, 2);
});
