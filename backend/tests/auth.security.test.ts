import assert from "node:assert/strict";
import test from "node:test";

import {
  createAccessToken,
  createAdminAccessToken,
  generateOtp,
  generateRefreshToken,
  hashOpaqueToken,
  hashPassword,
  keyedHash,
  verifyAccessToken,
  verifyAdminAccessToken,
  verifyPassword,
} from "../src/modules/auth/auth.security.js";

const secret = "unit-test-access-token-secret-with-more-than-thirty-two-characters";

test("password hashes are salted, memory-hard and verify without storing plaintext", async () => {
  const password = "Correct Horse Battery Staple 2026!";
  const first = await hashPassword(password);
  const second = await hashPassword(password);

  assert.match(first, /^scrypt\$32768\$8\$1\$/);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword("not-the-password", first), false);
  assert.equal(await verifyPassword(password, null), false);
});

test("access tokens bind customer and session, and reject tampering or expiry", () => {
  const identity = {
    customerId: "f6f8f2f5-99ec-47f5-9dbe-2ee70a770f9e",
    sessionId: "44f74f12-963d-4710-8bb2-21c125f328ce",
  };
  const token = createAccessToken(identity, secret, 1_800_000_000);
  assert.deepEqual(verifyAccessToken(token, secret, 1_800_000_001), identity);
  assert.throws(() => verifyAccessToken(token, secret, 1_800_000_901), /sign in again/i);
  assert.throws(() => verifyAccessToken(`${token.slice(0, -1)}x`, secret, 1_800_000_001), /valid access token/i);
});

test("opaque refresh tokens have high entropy and are stored only as hashes", () => {
  const first = generateRefreshToken();
  const second = generateRefreshToken();
  assert.match(first, /^[A-Za-z0-9_-]{64}$/);
  assert.notEqual(first, second);
  assert.notEqual(hashOpaqueToken(first), first);
  assert.equal(hashOpaqueToken(first), hashOpaqueToken(first));
});

test("OTP generation uses exactly six decimal digits and keyed hashes are purpose-bound", () => {
  const code = generateOtp();
  assert.match(code, /^\d{6}$/);
  assert.notEqual(
    keyedHash(secret, "otp-destination", "qa@example.test"),
    keyedHash(secret, "otp-code", "qa@example.test"),
  );
  assert.notEqual(
    keyedHash(secret, "otp-destination", "qa@example.test"),
    keyedHash(secret, "otp-destination", "other@example.test"),
  );
});

test("admin access tokens use a separate audience and cannot authenticate customer sessions", () => {
  const identity = {
    adminId: "f6f8f2f5-99ec-47f5-9dbe-2ee70a770f9e",
    sessionId: "44f74f12-963d-4710-8bb2-21c125f328ce",
  };
  const token = createAdminAccessToken(identity, secret, 1_800_000_000);
  assert.deepEqual(verifyAdminAccessToken(token, secret, 1_800_000_001), identity);
  assert.throws(() => verifyAccessToken(token, secret, 1_800_000_001), /sign in again/i);

  const customerToken = createAccessToken(
    { customerId: identity.adminId, sessionId: identity.sessionId },
    secret,
    1_800_000_000,
  );
  assert.throws(() => verifyAdminAccessToken(customerToken, secret, 1_800_000_001), /sign in again/i);
});
