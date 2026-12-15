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
  assert.equal(config.ADMIN_BOOTSTRAP_ENABLED, "false");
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

test("requires the complete S3-compatible media storage configuration", () => {
  assert.throws(() => parseConfig({
    ...validDevelopmentConfig,
    MEDIA_STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    MEDIA_STORAGE_BUCKET: "naseer-media",
  }), /configure the S3 endpoint, bucket, access key, secret key and public base URL together/);

  const config = parseConfig({
    ...validDevelopmentConfig,
    MEDIA_STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    MEDIA_STORAGE_REGION: "auto",
    MEDIA_STORAGE_BUCKET: "naseer-media",
    MEDIA_STORAGE_ACCESS_KEY_ID: "test-access-key",
    MEDIA_STORAGE_SECRET_ACCESS_KEY: "test-secret-key",
    MEDIA_PUBLIC_BASE_URL: "https://cdn.example.test",
    MEDIA_UPLOAD_MAX_BYTES: "4194304",
  });
  assert.equal(config.MEDIA_UPLOAD_MAX_BYTES, 4 * 1024 * 1024);
  assert.equal(config.MEDIA_STORAGE_REGION, "auto");
});

test("rejects insecure production media endpoints and public URLs", () => {
  const production = {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:pass@db.example.com:5432/store",
    DATABASE_SSL_MODE: "verify-full",
    AUTH_ACCESS_TOKEN_SECRET: "production-access-secret-that-is-different-and-long-enough",
    OTP_HASH_SECRET: "production-otp-secret-also-different-and-long-enough-123",
    CORS_ORIGINS: "https://store.example.com",
    MEDIA_STORAGE_ENDPOINT: "http://storage.internal",
    MEDIA_STORAGE_BUCKET: "naseer-media",
    MEDIA_STORAGE_ACCESS_KEY_ID: "test-access-key",
    MEDIA_STORAGE_SECRET_ACCESS_KEY: "test-secret-key",
    MEDIA_PUBLIC_BASE_URL: "http://cdn.example.test",
  };
  assert.throws(() => parseConfig(production), /production media storage endpoints must use HTTPS/);
  assert.throws(() => parseConfig({
    ...production, MEDIA_STORAGE_ENDPOINT: "https://storage.example.test",
  }), /production public media URLs must use HTTPS/);
});

test("one-time owner bootstrap requires all credentials and a strong password", () => {
  assert.throws(
    () => parseConfig({ ...validDevelopmentConfig, ADMIN_BOOTSTRAP_ENABLED: "true" }),
    /one-time owner bootstrap requires username, email and a 16\+ character password/,
  );

  const config = parseConfig({
    ...validDevelopmentConfig,
    ADMIN_BOOTSTRAP_ENABLED: "true",
    ADMIN_BOOTSTRAP_USERNAME: "owner",
    ADMIN_BOOTSTRAP_EMAIL: "owner@example.test",
    ADMIN_BOOTSTRAP_PASSWORD: "one-time-bootstrap-password-2026",
  });
  assert.equal(config.ADMIN_BOOTSTRAP_ENABLED, "true");

  assert.throws(
    () => parseConfig({
      ...validDevelopmentConfig,
      ADMIN_BOOTSTRAP_ENABLED: "false",
      ADMIN_BOOTSTRAP_USERNAME: "owner",
    }),
    /remove bootstrap credentials/,
  );
});
