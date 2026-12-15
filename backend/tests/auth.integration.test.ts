import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { runMigrations } from "../src/db/migrate.js";
import { createDatabasePool } from "../src/db/pool.js";
import { createLogger } from "../src/observability/logger.js";
import type { OtpDelivery, OtpDeliveryMessage } from "../src/modules/auth/auth.service.js";

test("customer verification, session rotation, logout and password reset persist in PostgreSQL", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().slice(0, 8);
  const email = `qa+${suffix}@example.test`;
  const phone = "+8801712345678";
  const testPassphrase = ["QA", "customer", "test", suffix, "2026"].join("-");
  const replacementPassphrase = ["QA", "replacement", "test", suffix, "2026"].join("-");
  const delivered: OtpDeliveryMessage[] = [];
  const otpDelivery: OtpDelivery = {
    send: async (message) => { delivered.push(message); },
  };

  const cleanup = { customerId: undefined as string | undefined };
  const server = createServer(createApp({ config, database, logger, otpDelivery }));

  context.after(async () => {
    if (cleanup.customerId) await database.query("DELETE FROM customers WHERE id = $1", [cleanup.customerId]);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Auth test server did not bind.");
  const base = `http://127.0.0.1:${address.port}`;
  const jsonHeaders = { "Content-Type": "application/json" };

  const registration = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      fullName: "QA Auth Customer",
      email,
      phone,
      password: testPassphrase,
    }),
  });
  assert.equal(registration.status, 201);
  const registrationPayload = await registration.json() as { data: { customer: { id: string; status: string } } };
  cleanup.customerId = registrationPayload.data.customer.id;
  assert.equal(registrationPayload.data.customer.status, "pending_verification");

  const preVerificationLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: email, password: testPassphrase }),
  });
  assert.equal(preVerificationLogin.status, 401);

  const requestOtp = await fetch(`${base}/api/v1/auth/otp/request`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ destination: email, purpose: "verify_email" }),
  });
  assert.equal(requestOtp.status, 202);
  const verificationCode = delivered.at(-1)?.code;
  assert.ok(verificationCode);

  const invalidOtpCode = verificationCode === "000000" ? "000001" : "000000";
  const wrongOtp = await fetch(`${base}/api/v1/auth/otp/verify`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ destination: email, purpose: "verify_email", code: invalidOtpCode }),
  });
  assert.equal(wrongOtp.status, 400);

  const verified = await fetch(`${base}/api/v1/auth/otp/verify`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ destination: email, purpose: "verify_email", code: verificationCode }),
  });
  assert.equal(verified.status, 200);

  // Verifying email must not implicitly verify the second, separate phone identifier.
  const unverifiedPhoneLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: phone, password: testPassphrase }),
  });
  assert.equal(unverifiedPhoneLogin.status, 401);

  const requestPhoneOtp = await fetch(`${base}/api/v1/auth/otp/request`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ destination: phone, purpose: "verify_phone" }),
  });
  assert.equal(requestPhoneOtp.status, 202);
  const phoneCode = delivered.at(-1)?.code;
  assert.ok(phoneCode);
  const verifyPhone = await fetch(`${base}/api/v1/auth/otp/verify`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ destination: phone, purpose: "verify_phone", code: phoneCode }),
  });
  assert.equal(verifyPhone.status, 200);

  const login = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: email, password: testPassphrase }),
  });
  assert.equal(login.status, 200);
  const loginPayload = await login.json() as { data: { accessToken: string } };
  const loginCookie = login.headers.get("set-cookie");
  assert.ok(loginCookie);
  const firstRefresh = loginCookie.match(/naseer_refresh=([^;]+)/)?.[1];
  assert.ok(firstRefresh);

  const me = await fetch(`${base}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${loginPayload.data.accessToken}` },
  });
  assert.equal(me.status, 200);

  const refresh = await fetch(`${base}/api/v1/auth/refresh`, {
    method: "POST",
    headers: {
      Cookie: `naseer_refresh=${firstRefresh}`,
      "X-Refresh-Request": "1",
    },
  });
  assert.equal(refresh.status, 200);
  const refreshed = await refresh.json() as { data: { accessToken: string } };
  const rotatedCookie = refresh.headers.get("set-cookie");
  assert.ok(rotatedCookie);
  const secondRefresh = rotatedCookie.match(/naseer_refresh=([^;]+)/)?.[1];
  assert.ok(secondRefresh);
  assert.notEqual(secondRefresh, firstRefresh);

  const replay = await fetch(`${base}/api/v1/auth/refresh`, {
    method: "POST",
    headers: {
      Cookie: `naseer_refresh=${firstRefresh}`,
      "X-Refresh-Request": "1",
    },
  });
  assert.equal(replay.status, 401);

  const logout = await fetch(`${base}/api/v1/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${refreshed.data.accessToken}` },
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0/);

  const revoked = await fetch(`${base}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${refreshed.data.accessToken}` },
  });
  assert.equal(revoked.status, 401);

  const resetRequest = await fetch(`${base}/api/v1/auth/otp/request`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ destination: email, purpose: "password_reset" }),
  });
  assert.equal(resetRequest.status, 202);
  const resetCode = delivered.at(-1)?.code;
  assert.ok(resetCode);

  const reset = await fetch(`${base}/api/v1/auth/otp/verify`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      destination: email,
      purpose: "password_reset",
      code: resetCode,
      newPassword: replacementPassphrase,
    }),
  });
  assert.equal(reset.status, 200);

  const oldPassphrase = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: email, password: testPassphrase }),
  });
  assert.equal(oldPassphrase.status, 401);

  const newPassphrase = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: email, password: replacementPassphrase }),
  });
  assert.equal(newPassphrase.status, 200);

  const phoneLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: phone, password: replacementPassphrase }),
  });
  assert.equal(phoneLogin.status, 200);
});
