import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { createDatabasePool } from "../src/db/pool.js";
import { runMigrations } from "../src/db/migrate.js";
import { createLogger } from "../src/observability/logger.js";
import { bootstrapInitialOwner } from "../src/modules/admin/bootstrap.js";
import { requireAdminRole } from "../src/modules/admin/admin.service.js";

test("one-time owner bootstrap and admin sessions enforce role, audience and revocation", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().slice(0, 8);
  const username = "qa-owner-" + suffix;
  const email = "qa-owner-" + suffix + "@example.test";
  const password = ["QA", "owner", "test", suffix, "2026"].join("-");
  const cleanup = { adminId: undefined as string | undefined };
  const server = createServer(createApp({ config, database, logger }));

  context.after(async () => {
    if (cleanup.adminId) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = $1", [cleanup.adminId]);
      await database.query("DELETE FROM admin_users WHERE id = $1", [cleanup.adminId]);
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);
  const owner = await bootstrapInitialOwner(database, { username, email, password });
  cleanup.adminId = owner.id;
  assert.equal(owner.role, "owner");

  await assert.rejects(
    () => bootstrapInitialOwner(database, {
      username: "second-owner-" + suffix,
      email: "second-" + email,
      password: password + "-extra",
    }),
    /permanently closed/,
  );

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Admin test server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const jsonHeaders = { "Content-Type": "application/json" };

  const invalid = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: username, password: "incorrect-password" }),
  });
  assert.equal(invalid.status, 401);

  const login = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: email, password }),
  });
  assert.equal(login.status, 200);
  const loginPayload = await login.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(loginPayload.data.admin.role, "owner");

  const cookie = login.headers.get("set-cookie");
  assert.ok(cookie);
  const refreshToken = cookie.match(/naseer_admin_refresh=([^;]+)/)?.[1];
  assert.ok(refreshToken);

  const me = await fetch(base + "/api/v1/admin/auth/me", {
    headers: { Authorization: "Bearer " + loginPayload.data.accessToken },
  });
  assert.equal(me.status, 200);

  await assert.rejects(
    () => requireAdminRole(database, config, "Bearer " + loginPayload.data.accessToken, ["manager"]),
    /cannot perform this action/,
  );

  const customerEndpoint = await fetch(base + "/api/v1/auth/me", {
    headers: { Authorization: "Bearer " + loginPayload.data.accessToken },
  });
  assert.equal(customerEndpoint.status, 401);

  const missingHeader = await fetch(base + "/api/v1/admin/auth/refresh", {
    method: "POST",
    headers: { Cookie: "naseer_admin_refresh=" + refreshToken },
  });
  assert.equal(missingHeader.status, 403);

  const refresh = await fetch(base + "/api/v1/admin/auth/refresh", {
    method: "POST",
    headers: {
      Cookie: "naseer_admin_refresh=" + refreshToken,
      "X-Admin-Refresh-Request": "1",
    },
  });
  assert.equal(refresh.status, 200);
  const refreshed = await refresh.json() as { data: { accessToken: string } };
  const rotatedCookie = refresh.headers.get("set-cookie");
  assert.ok(rotatedCookie);
  const nextRefresh = rotatedCookie.match(/naseer_admin_refresh=([^;]+)/)?.[1];
  assert.ok(nextRefresh);
  assert.notEqual(nextRefresh, refreshToken);

  const replay = await fetch(base + "/api/v1/admin/auth/refresh", {
    method: "POST",
    headers: {
      Cookie: "naseer_admin_refresh=" + refreshToken,
      "X-Admin-Refresh-Request": "1",
    },
  });
  assert.equal(replay.status, 401);

  const logout = await fetch(base + "/api/v1/admin/auth/logout", {
    method: "POST",
    headers: { Authorization: "Bearer " + refreshed.data.accessToken },
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0/);

  const revoked = await fetch(base + "/api/v1/admin/auth/me", {
    headers: { Authorization: "Bearer " + refreshed.data.accessToken },
  });
  assert.equal(revoked.status, 401);

  const audit = await database.query<{ action: string } & import("pg").QueryResultRow>(
    "SELECT action FROM admin_audit_logs WHERE admin_user_id = $1 ORDER BY created_at",
    [cleanup.adminId],
  );
  assert.deepEqual(audit.rows.map((row) => row.action), [
    "owner_bootstrapped",
    "admin_login",
    "admin_logout",
  ]);
});
