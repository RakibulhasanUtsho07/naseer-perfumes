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
import { requireAdminRole } from "../src/modules/admin/admin.service.js";

test("one-time owner bootstrap and admin sessions enforce role, audience and revocation", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().slice(0, 8);
  const username = "qa-owner-" + suffix;
  const email = "qa-owner-" + suffix + "@example.test";
  const password = ["QA", "owner", "test", suffix, "2026"].join("-");
  const cleanup = {
    adminId: undefined as string | undefined,
    managerId: undefined as string | undefined,
    checkoutSetting: undefined as { value: unknown; is_public: boolean } | undefined,
    hadCheckoutSetting: false,
  };
  const server = createServer(createApp({ config, database, logger }));

  const previousCheckoutSetting = await database.query<{
    value: unknown;
    is_public: boolean;
  } & QueryResultRow>(
    "SELECT value, is_public FROM site_settings WHERE key = 'checkout_config'",
  );
  cleanup.hadCheckoutSetting = previousCheckoutSetting.rows.length > 0;
  cleanup.checkoutSetting = previousCheckoutSetting.rows[0];

  context.after(async () => {
    if (cleanup.managerId) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = $1", [cleanup.managerId]);
      await database.query("DELETE FROM admin_users WHERE id = $1", [cleanup.managerId]);
    }
    if (cleanup.adminId) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = $1", [cleanup.adminId]);
      await database.query("DELETE FROM admin_users WHERE id = $1", [cleanup.adminId]);
    }
    if (cleanup.hadCheckoutSetting && cleanup.checkoutSetting) {
      await database.query(
        "INSERT INTO site_settings (key, value, is_public) VALUES ('checkout_config', $1::JSONB, $2) " +
        "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, is_public = EXCLUDED.is_public, " +
        "updated_by_admin_id = NULL, updated_at = NOW()",
        [JSON.stringify(cleanup.checkoutSetting.value), cleanup.checkoutSetting.is_public],
      );
    } else {
      await database.query("DELETE FROM site_settings WHERE key = 'checkout_config'");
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

  const settingsBody = {
    shippingFeePaisa: 1200,
    taxRateBps: 500,
    codEnabled: true,
  };
  const settingsUpdate = await fetch(base + "/api/v1/admin/settings/checkout", {
    method: "PUT",
    headers: {
      ...jsonHeaders,
      Authorization: "Bearer " + loginPayload.data.accessToken,
    },
    body: JSON.stringify(settingsBody),
  });
  assert.equal(settingsUpdate.status, 200);
  const settingsUpdated = await settingsUpdate.json() as {
    data: { configured: boolean; settings: typeof settingsBody };
  };
  assert.equal(settingsUpdated.data.configured, true);
  assert.deepEqual(settingsUpdated.data.settings, settingsBody);

  const settingsRead = await fetch(base + "/api/v1/admin/settings/checkout", {
    headers: { Authorization: "Bearer " + loginPayload.data.accessToken },
  });
  assert.equal(settingsRead.status, 200);
  const settingsReadPayload = await settingsRead.json() as {
    data: { settings: typeof settingsBody };
  };
  assert.deepEqual(settingsReadPayload.data.settings, settingsBody);

  const managerPassword = ["QA", "manager", "temporary", suffix, "2026"].join("-");
  const managerHash = await hashPassword(managerPassword);
  const manager = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO admin_users (username, email, password_hash, role) " +
    "VALUES ($1, $2, $3, 'manager') RETURNING id",
    ["qa-manager-" + suffix, "qa-manager-" + suffix + "@example.test", managerHash],
  );
  cleanup.managerId = manager.rows[0]?.id;
  assert.ok(cleanup.managerId);

  const managerLogin = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      identifier: "qa-manager-" + suffix,
      password: managerPassword,
    }),
  });
  assert.equal(managerLogin.status, 200);
  const managerPayload = await managerLogin.json() as { data: { accessToken: string } };

  const managerSettingsRead = await fetch(base + "/api/v1/admin/settings/checkout", {
    headers: { Authorization: "Bearer " + managerPayload.data.accessToken },
  });
  assert.equal(managerSettingsRead.status, 403);

  const managerSettingsWrite = await fetch(base + "/api/v1/admin/settings/checkout", {
    method: "PUT",
    headers: {
      ...jsonHeaders,
      Authorization: "Bearer " + managerPayload.data.accessToken,
    },
    body: JSON.stringify({ shippingFeePaisa: 0, taxRateBps: 0, codEnabled: false }),
  });
  assert.equal(managerSettingsWrite.status, 403);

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
    "checkout_settings_updated",
    "admin_logout",
  ]);
});
