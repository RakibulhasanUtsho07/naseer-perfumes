import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { AppConfig } from "../../config/env.js";

export type MediaStorage = {
  putObject(input: { key: string; body: Buffer; contentType: string }): Promise<void>;
  deleteObject(key: string): Promise<void>;
};

const IMAGE_SIGNATURES: Record<string, { extension: string; matches: (bytes: Buffer) => boolean }> = {
  "image/jpeg": { extension: "jpg", matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { extension: "png", matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])) },
  "image/webp": { extension: "webp", matches: (b) => b.length >= 12 && b.toString("ascii",0,4) === "RIFF" && b.toString("ascii",8,12) === "WEBP" },
  "image/avif": { extension: "avif", matches: (b) => b.length >= 12 && b.toString("ascii",4,8) === "ftyp" && ["avif","avis"].includes(b.toString("ascii",8,12)) },
};

export function detectImageExtension(contentType: string, bytes: Buffer): string | null {
  const signature = IMAGE_SIGNATURES[contentType];
  return signature?.matches(bytes) ? signature.extension : null;
}

export function createS3MediaStorage(config: AppConfig): MediaStorage | null {
  if (!config.MEDIA_STORAGE_ENDPOINT || !config.MEDIA_STORAGE_BUCKET ||
      !config.MEDIA_STORAGE_ACCESS_KEY_ID || !config.MEDIA_STORAGE_SECRET_ACCESS_KEY) return null;
  const client = new S3Client({
    endpoint: config.MEDIA_STORAGE_ENDPOINT,
    region: config.MEDIA_STORAGE_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: config.MEDIA_STORAGE_ACCESS_KEY_ID, secretAccessKey: config.MEDIA_STORAGE_SECRET_ACCESS_KEY },
  });
  const bucket = config.MEDIA_STORAGE_BUCKET;
  return {
    async putObject({ key, body, contentType }) {
      await client.send(new PutObjectCommand({
        Bucket: bucket, Key: key, Body: body, ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }));
    },
    async deleteObject(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}
