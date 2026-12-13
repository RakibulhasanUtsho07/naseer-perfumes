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
import { bootstrapInitialOwner } from "../src/modules/admin/bootstrap.js";

test("Owner and Manager coupon management validates campaigns and audits every mutation", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const username = "qa-coupon-owner-" + suffix;
  const email = username + "@example.test";
  const password = ["QA", "coupon", "owner", suffix, "2026"].join("-");
  const code = "QA-" + suffix.toUpperCase();
  const server = createServer(createApp({ config, database, logger }));
  const cleanup = {
    ownerId: undefined as string | undefined,
    couponId: undefined as string | undefined,
  };

  context.after(async () => {
    if (cleanup.couponId) {
      await database.query("DELETE FROM admin_audit_logs WHERE resource_id = $1", [cleanup.cleanup.couponId]);
      await database.query("DELETE FROM coupons WHERE id = $1", [cleanup.cleanup.couponId]);
    }
    if (cleanup.ownerId) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = $1", [cleanup.ownerId]);
      await database.query("DELETE FROM admin_users WHERE id = $1", [cleanup.ownerId]);
    }
    // Integration files reuse the loopback IP; clear this test-only shared bucket
    // so one suite cannot rate-limit unrelated suites in the same ephemeral database.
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
  const owner = await bootstrapInitialOwner(database, { username, email, password });
  cleanup.ownerId = owner.id;

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Coupon integration server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const jsonHeaders = { "Content-Type": "application/json" };

  const unauthorized = await fetch(base + "/api/v1/admin/coupons");
  assert.equal(unauthorized.status, 401);

  const login = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: email, password }),
  });
  assert.equal(login.status, 200);
  const loginPayload = await login.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(loginPayload.data.admin.role, "owner");
  const auth = { Authorization: "Bearer " + loginPayload.data.accessToken };

  const invalidPercentage = await fetch(base + "/api/v1/admin/coupons", {
    method: "POST",
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({
      code, discountType: "percentage", discountValue: 101,
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    }),
  });
  assert.equal(invalidPercentage.status, 400);

  const startsAt = new Date(Date.now() - 60_000).toISOString();
  const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
  const create = await fetch(base + "/api/v1/admin/coupons", {
    method: "POST",
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({
      code: code.toLowerCase(),
      discountType: "percentage",
      discountValue: 20,
      minimumOrderPaisa: 10000,
      maximumDiscountPaisa: 5000,
      startsAt,
      expiresAt,
      maximumUses: 10,
      perCustomerLimit: 2,
    }),
  });
  assert.equal(create.status, 201);
  const createPayload = await create.json() as { data: { coupon: { id: string; code: string; totalUses: number; isActive: boolean } } };
  cleanup.cleanup.couponId = createPayload.data.coupon.id;
  assert.equal(createPayload.data.coupon.code, code);
  assert.equal(createPayload.data.coupon.totalUses, 0);
  assert.equal(createPayload.data.coupon.isActive, true);

  const duplicate = await fetch(base + "/api/v1/admin/coupons", {
    method: "POST",
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({
      code, discountType: "fixed_paisa", discountValue: 500,
      startsAt, expiresAt,
    }),
  });
  assert.equal(duplicate.status, 409);

  const list = await fetch(base + "/api/v1/admin/coupons?search=" + code);
  assert.equal(list.status, 401);
  const authenticatedList = await fetch(base + "/api/v1/admin/coupons?search=" + code, { headers: auth });
  assert.equal(authenticatedList.status, 200);
  const listPayload = await authenticatedList.json() as {
    data: { coupons: Array<{ id: string; maximumUses: number; totalUses: number }>; pagination: { total: number } };
  };
  assert.equal(listPayload.data.pagination.total, 1);
  assert.equal(listPayload.data.coupons[0]?.id, cleanup.couponId);
  assert.equal(listPayload.data.coupons[0]?.maximumUses, 10);
  assert.equal(listPayload.data.coupons[0]?.totalUses, 0);

  const invalidWindow = await fetch(base + "/api/v1/admin/coupons/" + cleanup.cleanup.couponId, {
    method: "PATCH",
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ startsAt: new Date(Date.now() + 172_800_000).toISOString() }),
  });
  assert.equal(invalidWindow.status, 400);

  const update = await fetch(base + "/api/v1/admin/coupons/" + cleanup.cleanup.couponId, {
    method: "PATCH",
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ discountValue: 25, perCustomerLimit: 3 }),
  });
  assert.equal(update.status, 200);
  const updatePayload = await update.json() as { data: { coupon: { discountValue: string; perCustomerLimit: number } } };
  assert.equal(updatePayload.data.coupon.discountValue, "25");
  assert.equal(updatePayload.data.coupon.perCustomerLimit, 3);

  const disable = await fetch(base + "/api/v1/admin/coupons/" + cleanup.cleanup.couponId, {
    method: "PATCH",
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(disable.status, 200);
  const disablePayload = await disable.json() as { data: { coupon: { isActive: boolean } } };
  assert.equal(disablePayload.data.coupon.isActive, false);

  const filtered = await fetch(base + "/api/v1/admin/coupons?isActive=false", { headers: auth });
  assert.equal(filtered.status, 200);
  const filteredPayload = await filtered.json() as { data: { coupons: Array<{ id: string }> } };
  assert.ok(filteredPayload.data.coupons.some((coupon) => coupon.id === cleanup.couponId));

  const audit = await database.query<{ count: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM admin_audit_logs WHERE resource_id = $1 AND resource_type = 'coupon'",
    [cleanup.couponId],
  );
  assert.equal(audit.rows[0]?.count, 3);
});
