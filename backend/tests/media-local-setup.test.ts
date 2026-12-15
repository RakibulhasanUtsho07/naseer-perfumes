import assert from "node:assert/strict";
import test from "node:test";

import { assertLocalMediaTarget } from "../src/scripts/media-local-setup.js";

const valid = {
  NODE_ENV: "development" as const,
  MEDIA_STORAGE_ENDPOINT: "http://127.0.0.1:9000",
  MEDIA_STORAGE_BUCKET: "naseer-perfumes-media-dev",
  MEDIA_PUBLIC_BASE_URL: "http://127.0.0.1:9000/naseer-perfumes-media-dev",
};

test("local media setup accepts only the loopback development RustFS target", () => {
  assert.doesNotThrow(() => assertLocalMediaTarget(valid));
});

test("local media setup rejects non-loopback providers such as Cloudflare R2", () => {
  assert.throws(
    () => assertLocalMediaTarget({
      ...valid,
      MEDIA_STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
      MEDIA_PUBLIC_BASE_URL: "https://images.example.com",
    }),
    /non-loopback or non-HTTP/,
  );
});

test("local media setup rejects production configuration", () => {
  assert.throws(
    () => assertLocalMediaTarget({ ...valid, NODE_ENV: "production" }),
    /only when NODE_ENV=development/,
  );
});

test("local media setup rejects a bucket other than the dedicated dev bucket", () => {
  assert.throws(
    () => assertLocalMediaTarget({ ...valid, MEDIA_STORAGE_BUCKET: "naseer-perfumes-media" }),
    /only manages the exact development bucket/,
  );
});

test("local media setup rejects a public URL on another host or path", () => {
  assert.throws(
    () => assertLocalMediaTarget({ ...valid, MEDIA_PUBLIC_BASE_URL: "http://localhost:9000/other-bucket" }),
    /loopback endpoint followed by/,
  );
});
