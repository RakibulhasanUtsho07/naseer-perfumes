import assert from "node:assert/strict";
import test from "node:test";

import { parseConfig } from "../src/config/env.js";

const validDevelopmentConfig = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://naseer_app:local-password@localhost:5432/naseer_perfumes",
  AUTH_ACCESS_TOKEN_SECRET: "test-only-access-secret-with-more-than-thirty-two-characters",
  OTP_HASH_SECRET: "test-only-otp-secret-with-more-than-thirty-two-characters",
  CORS_ORIGINS: "http://localhost:3000",
};

test("loads safe defaults for local/test configuration", () => {
  const config = parseConfig(validDevelopmentConfig);
  assert.equal(config.PORT, 4000);
  assert.equal(config.TRUST_PROXY_HOPS, 0);
  assert.equal(config.RATE_LIMIT_WINDOW_MS, 60_000);
  assert.equal(config.RATE_LIMIT_MAX, 120);
  assert.deepEqual(config.CORS_ORIGINS, ["http://localhost:3000"]);
});

test("accepts production configuration only with verified TLS and HTTPS origins", () => {
  const config = parseConfig({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:pass@db.example.com:5432/store",
    DATABASE_SSL_MODE: "verify-full",
    AUTH_ACCESS_TOKEN_SECRET: "production-access-secret-that-is-different-and-long-enough",
    OTP_HASH_SECRET: "production-otp-secret-also-different-and-long-enough-123",
    CORS_ORIGINS: "https://naseer-perfumes.vercel.app,https://www.naseer-perfumes.com",
  });
  assert.equal(config.DATABASE_SSL_MODE, "verify-full");
  assert.equal(config.CORS_ORIGINS.length, 2);
});

test("rejects wildcard CORS origins", () => {
  assert.throws(
    () => parseConfig({ ...validDevelopmentConfig, CORS_ORIGINS: "*" }),
    /Invalid backend configuration/,
  );
});

test("rejects insecure database TLS in production", () => {
  assert.throws(
    () => parseConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/store",
      AUTH_ACCESS_TOKEN_SECRET: "production-access-secret-that-is-different-and-long-enough",
      OTP_HASH_SECRET: "production-otp-secret-also-different-and-long-enough-123",
      DATABASE_SSL_MODE: "disable",
      CORS_ORIGINS: "https://store.example.com",
    }),
    /verified database TLS/,
  );
});

test("rejects non-PostgreSQL connection URLs", () => {
  assert.throws(
    () => parseConfig({ ...validDevelopmentConfig, DATABASE_URL: "mysql://localhost/store" }),
    /PostgreSQL connection URL/,
  );
});

test("rejects duplicate origins and invalid ports", () => {
  assert.throws(
    () => parseConfig({ ...validDevelopmentConfig, CORS_ORIGINS: "http://localhost:3000,http://localhost:3000" }),
    /duplicate origins/,
  );
  assert.throws(
    () => parseConfig({ ...validDevelopmentConfig, PORT: "70000" }),
    /Invalid backend configuration/,
  );
});
