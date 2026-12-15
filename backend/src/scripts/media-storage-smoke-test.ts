import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

import { loadConfig } from "../config/env.js";

const CONFIRMATION = "I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qT8AAAAASUVORK5CYII=",
  "base64",
);

function statusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("$metadata" in error)) return undefined;
  const metadata = error.$metadata;
  if (typeof metadata !== "object" || metadata === null || !("httpStatusCode" in metadata)) return undefined;
  return typeof metadata.httpStatusCode === "number" ? metadata.httpStatusCode : undefined;
}

function isNotFound(error: unknown): boolean {
  if (statusCode(error) === 404) return true;
  if (typeof error !== "object" || error === null || !("name" in error)) return false;
  return error.name === "NotFound" || error.name === "NoSuchKey";
}

function describeError(error: unknown): string {
  const name = error instanceof Error ? error.name : "UnknownError";
  const message = error instanceof Error ? error.message : "";
  const secrets = [
    process.env.MEDIA_STORAGE_ACCESS_KEY_ID,
    process.env.MEDIA_STORAGE_SECRET_ACCESS_KEY,
    process.env.RUSTFS_ACCESS_KEY,
    process.env.RUSTFS_SECRET_KEY,
    process.env.DATABASE_URL,
    process.env.POSTGRES_PASSWORD,
  ].filter((value): value is string => Boolean(value));
  let safeMessage = message;
  for (const secret of secrets) safeMessage = safeMessage.replaceAll(secret, "[REDACTED]");
  const status = statusCode(error);
  return name + (status ? " (HTTP " + status + ")" : "") +
    (safeMessage ? ": " + safeMessage.slice(0, 240) : "");
}

async function main(): Promise<void> {
  if (process.env.MEDIA_STORAGE_SMOKE_TEST_CONFIRM !== CONFIRMATION) {
    throw new Error(
      "Refusing to write to object storage. Set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=" + CONFIRMATION +
      " to explicitly authorize one temporary upload and delete.",
    );
  }

  const publicCheckSetting = process.env.MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL;
  if (publicCheckSetting !== undefined && publicCheckSetting !== "true" && publicCheckSetting !== "false") {
    throw new Error("MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL must be true or false.");
  }

  const config = loadConfig();
  if (!config.MEDIA_STORAGE_ENDPOINT || !config.MEDIA_STORAGE_BUCKET ||
      !config.MEDIA_STORAGE_ACCESS_KEY_ID || !config.MEDIA_STORAGE_SECRET_ACCESS_KEY ||
      !config.MEDIA_PUBLIC_BASE_URL) {
    throw new Error("Complete S3-compatible media storage configuration is required.");
  }

  const endpoint = new URL(config.MEDIA_STORAGE_ENDPOINT);
  const publicBase = config.MEDIA_PUBLIC_BASE_URL.endsWith("/")
    ? config.MEDIA_PUBLIC_BASE_URL
    : config.MEDIA_PUBLIC_BASE_URL + "/";
  const key = "smoke-tests/" + randomUUID() + ".png";
  const publicUrl = new URL(key.split("/").map(encodeURIComponent).join("/"), publicBase);
  const checkPublicUrl = publicCheckSetting === "true";

  const client = new S3Client({
    endpoint: config.MEDIA_STORAGE_ENDPOINT,
    region: config.MEDIA_STORAGE_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.MEDIA_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: config.MEDIA_STORAGE_SECRET_ACCESS_KEY,
    },
  });

  let writeAttempted = false;
  let operationFailure: unknown;
  let cleanupFailure: unknown;

  console.log("S3-compatible media storage smoke test");
  console.log("Endpoint: " + endpoint.origin);
  console.log("Bucket: " + config.MEDIA_STORAGE_BUCKET);
  console.log("Public URL check: " + (checkPublicUrl ? "enabled" : "disabled"));
  console.log("Temporary key: " + key);

  try {
    writeAttempted = true;
    await client.send(new PutObjectCommand({
      Bucket: config.MEDIA_STORAGE_BUCKET,
      Key: key,
      Body: PNG,
      ContentLength: PNG.length,
      ContentType: "image/png",
      CacheControl: "no-store",
      Metadata: { purpose: "operator-storage-smoke-test" },
    }));
    console.log("PASS: object upload");

    const head = await client.send(new HeadObjectCommand({
      Bucket: config.MEDIA_STORAGE_BUCKET,
      Key: key,
    }));
    if (head.ContentLength !== PNG.length || head.ContentType?.split(";")[0]?.trim() !== "image/png") {
      throw new Error("Stored object HEAD metadata did not match the smoke-test image.");
    }
    console.log("PASS: object HEAD metadata");

    const downloaded = await client.send(new GetObjectCommand({
      Bucket: config.MEDIA_STORAGE_BUCKET,
      Key: key,
    }));
    const downloadedBytes = await downloaded.Body?.transformToByteArray();
    if (!downloadedBytes || !Buffer.from(downloadedBytes).equals(PNG)) {
      throw new Error("Downloaded object bytes did not match the uploaded smoke-test image.");
    }
    console.log("PASS: object download and byte comparison");

    if (checkPublicUrl) {
      const response = await fetch(publicUrl, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error("Public image URL returned HTTP " + response.status + ".");
      const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      const responseBytes = Buffer.from(await response.arrayBuffer());
      if (contentType !== "image/png" || !responseBytes.equals(PNG)) {
        throw new Error("Public image URL content type or bytes did not match the uploaded image.");
      }
      console.log("PASS: public HTTPS image URL");
    }
  } catch (error) {
    operationFailure = error;
  } finally {
    if (writeAttempted) {
      try {
        await client.send(new DeleteObjectCommand({
          Bucket: config.MEDIA_STORAGE_BUCKET,
          Key: key,
        }));
        console.log("PASS: temporary object delete");
      } catch (error) {
        cleanupFailure = error;
      }
    }
    client.destroy();
  }

  if (operationFailure || cleanupFailure) {
    const failures = [
      operationFailure ? "storage operation: " + describeError(operationFailure) : null,
      cleanupFailure ? "temporary object cleanup: " + describeError(cleanupFailure) : null,
    ].filter((value): value is string => value !== null);
    throw new Error(failures.join("; "));
  }

  const verificationClient = new S3Client({
    endpoint: config.MEDIA_STORAGE_ENDPOINT,
    region: config.MEDIA_STORAGE_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.MEDIA_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: config.MEDIA_STORAGE_SECRET_ACCESS_KEY,
    },
  });
  try {
    try {
      await verificationClient.send(new HeadObjectCommand({
        Bucket: config.MEDIA_STORAGE_BUCKET,
        Key: key,
      }));
      throw new Error("Temporary object is still visible after deletion.");
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
    console.log("PASS: deleted object is no longer readable");
  } finally {
    verificationClient.destroy();
  }

  console.log("RESULT: storage smoke test passed; temporary object was removed.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error("RESULT: storage smoke test failed — " + describeError(error));
    if (error instanceof Error && error.message.startsWith("Refusing to write")) {
      console.error(error.message);
    }
    process.exitCode = 1;
  });
}
