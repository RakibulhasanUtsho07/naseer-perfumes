import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("media storage smoke test refuses writes without explicit operator confirmation", () => {
  const environment = { ...process.env, MEDIA_STORAGE_SMOKE_TEST_CONFIRM: "" };
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "src/scripts/media-storage-smoke-test.ts"],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env: environment,
      timeout: 15_000,
    },
  );

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Refusing to write to object storage/);
  assert.match(result.stderr, /explicitly authorize one temporary upload and delete/);
  assert.doesNotMatch(result.stdout, /^Endpoint:/m);
  assert.doesNotMatch(result.stdout, /^Bucket:/m);
});

test("media storage smoke test reports missing configuration without printing credentials", () => {
  const environment = {
    ...process.env,
    MEDIA_STORAGE_SMOKE_TEST_CONFIRM: "I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT",
    MEDIA_STORAGE_ENDPOINT: "",
    MEDIA_STORAGE_BUCKET: "",
    MEDIA_STORAGE_ACCESS_KEY_ID: "",
    MEDIA_STORAGE_SECRET_ACCESS_KEY: "",
    MEDIA_PUBLIC_BASE_URL: "",
  };
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "src/scripts/media-storage-smoke-test.ts"],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env: environment,
      timeout: 15_000,
    },
  );

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Complete S3-compatible media storage configuration is required/);
  assert.doesNotMatch(result.stdout + result.stderr, /MEDIA_STORAGE_SECRET_ACCESS_KEY=.*/);
});
