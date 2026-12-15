import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { loadConfig, type AppConfig } from "../config/env.js";

const LOCAL_BUCKET = "naseer-perfumes-media-dev";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

type LocalMediaTarget = Pick<
  AppConfig,
  "NODE_ENV" | "MEDIA_STORAGE_ENDPOINT" | "MEDIA_STORAGE_BUCKET" | "MEDIA_PUBLIC_BASE_URL"
>;

export function assertLocalMediaTarget(config: LocalMediaTarget): void {
  if (config.NODE_ENV !== "development") {
    throw new Error("Local media setup is allowed only when NODE_ENV=development.");
  }
  if (!config.MEDIA_STORAGE_ENDPOINT || !config.MEDIA_STORAGE_BUCKET || !config.MEDIA_PUBLIC_BASE_URL) {
    throw new Error("Complete local media endpoint, bucket and public URL configuration is required.");
  }

  const endpoint = new URL(config.MEDIA_STORAGE_ENDPOINT);
  if (
    endpoint.protocol !== "http:" ||
    !LOCAL_HOSTS.has(endpoint.hostname.replace(/^\[|\]$/g, "")) ||
    endpoint.username ||
    endpoint.password ||
    (endpoint.pathname !== "" && endpoint.pathname !== "/") ||
    endpoint.search ||
    endpoint.hash
  ) {
    throw new Error("Local media setup refuses non-loopback or non-HTTP storage endpoints.");
  }

  if (config.MEDIA_STORAGE_BUCKET !== LOCAL_BUCKET) {
    throw new Error("Local media setup only manages the exact development bucket: " + LOCAL_BUCKET + ".");
  }

  const publicUrl = new URL(config.MEDIA_PUBLIC_BASE_URL);
  if (
    publicUrl.protocol !== "http:" ||
    publicUrl.origin !== endpoint.origin ||
    publicUrl.pathname.replace(/\/$/, "") !== "/" + LOCAL_BUCKET ||
    publicUrl.username ||
    publicUrl.password ||
    publicUrl.search ||
    publicUrl.hash
  ) {
    throw new Error("Local public URL must be the loopback endpoint followed by /" + LOCAL_BUCKET + ".");
  }
}

function statusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("$metadata" in error)) return undefined;
  const metadata = error.$metadata;
  if (typeof metadata !== "object" || metadata === null || !("httpStatusCode" in metadata)) return undefined;
  return typeof metadata.httpStatusCode === "number" ? metadata.httpStatusCode : undefined;
}

function safeErrorSummary(error: unknown): string {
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
  const config = loadConfig();
  assertLocalMediaTarget(config);

  if (!config.MEDIA_STORAGE_ENDPOINT || !config.MEDIA_STORAGE_BUCKET ||
      !config.MEDIA_STORAGE_ACCESS_KEY_ID || !config.MEDIA_STORAGE_SECRET_ACCESS_KEY) {
    throw new Error("Complete S3-compatible media storage credentials are required.");
  }

  const client = new S3Client({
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
      await client.send(new HeadBucketCommand({ Bucket: LOCAL_BUCKET }));
      console.log("Bucket already exists: " + LOCAL_BUCKET);
    } catch (error) {
      if (statusCode(error) !== 404 && !(error instanceof Error && ["NotFound", "NoSuchBucket"].includes(error.name))) {
        throw error;
      }
      await client.send(new CreateBucketCommand({ Bucket: LOCAL_BUCKET }));
      console.log("Created bucket: " + LOCAL_BUCKET);
    }

    const policy = {
      Version: "2012-10-17",
      Statement: [{
        Sid: "AllowAnonymousReadForLocalProductImagesOnly",
        Effect: "Allow",
        Principal: "*",
        Action: ["s3:GetObject"],
        Resource: ["arn:aws:s3:::" + LOCAL_BUCKET + "/*"],
      }],
    };
    await client.send(new PutBucketPolicyCommand({
      Bucket: LOCAL_BUCKET,
      Policy: JSON.stringify(policy),
    }));

    console.log("Applied local-only anonymous GetObject policy.");
    console.log("S3 endpoint: " + config.MEDIA_STORAGE_ENDPOINT);
    console.log("Public image base URL: " + config.MEDIA_PUBLIC_BASE_URL);
    console.log("No list, upload or delete permissions were granted to anonymous users.");
  } finally {
    client.destroy();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error("Local media setup failed — " + safeErrorSummary(error));
    process.exitCode = 1;
  });
}
