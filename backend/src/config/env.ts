import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4_000),
  DATABASE_URL: z.string().url().refine(
    (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
    "must be a PostgreSQL connection URL",
  ),
  DATABASE_SSL_MODE: z.enum(["disable", "verify-full"]).default("disable"),
  AUTH_ACCESS_TOKEN_SECRET: z.string().min(32),
  OTP_HASH_SECRET: z.string().min(32),
  CORS_ORIGINS: z.string().default("http://localhost:3000")
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean)),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(120),
  LOG_LEVEL: z.enum(["silent", "error", "warn", "info"]).default("info"),
  ADMIN_BOOTSTRAP_ENABLED: z.enum(["true", "false"]).default("false"),
  ADMIN_BOOTSTRAP_USERNAME: z.string().trim().min(3).max(80).optional(),
  ADMIN_BOOTSTRAP_EMAIL: z.string().trim().email().max(254).optional(),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().min(16).max(128).optional(),
  MEDIA_STORAGE_ENDPOINT: z.string().url().optional(),
  MEDIA_STORAGE_REGION: z.string().trim().min(1).max(80).default("auto"),
  MEDIA_STORAGE_BUCKET: z.string().trim().min(3).max(63).optional(),
  MEDIA_STORAGE_ACCESS_KEY_ID: z.string().trim().min(1).max(256).optional(),
  MEDIA_STORAGE_SECRET_ACCESS_KEY: z.string().min(1).max(256).optional(),
  MEDIA_PUBLIC_BASE_URL: z.string().url().optional(),
  MEDIA_UPLOAD_MAX_BYTES: z.coerce.number().int().min(1_048_576).max(20 * 1024 * 1024).default(8 * 1024 * 1024),
}).superRefine((value, context) => {
  if (new Set(value.CORS_ORIGINS).size !== value.CORS_ORIGINS.length) {
    context.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "duplicate origins are not allowed" });
  }
  if (value.CORS_ORIGINS.length === 0) {
    context.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "at least one exact origin is required" });
  }
  for (const origin of value.CORS_ORIGINS) {
    try {
      const parsed = new URL(origin);
      if (parsed.origin !== origin || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new Error("invalid origin");
      }
      if (value.NODE_ENV === "production" && (parsed.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(parsed.hostname))) {
        throw new Error("production origins must be public HTTPS origins");
      }
    } catch {
      context.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: `invalid origin: ${origin}` });
    }
  }
  if (value.AUTH_ACCESS_TOKEN_SECRET === value.OTP_HASH_SECRET) {
    context.addIssue({ code: "custom", path: ["OTP_HASH_SECRET"], message: "must be different from AUTH_ACCESS_TOKEN_SECRET" });
  }
  if (value.NODE_ENV === "production" && (value.AUTH_ACCESS_TOKEN_SECRET.startsWith("change-me") || value.OTP_HASH_SECRET.startsWith("change-me"))) {
    context.addIssue({ code: "custom", path: ["AUTH_ACCESS_TOKEN_SECRET"], message: "production secrets must be replaced with independently generated values" });
  }
  if (value.ADMIN_BOOTSTRAP_ENABLED === "true") {
    if (!value.ADMIN_BOOTSTRAP_USERNAME || !value.ADMIN_BOOTSTRAP_EMAIL || !value.ADMIN_BOOTSTRAP_PASSWORD) {
      context.addIssue({
        code: "custom",
        path: ["ADMIN_BOOTSTRAP_ENABLED"],
        message: "one-time owner bootstrap requires username, email and a 16+ character password",
      });
    }
  } else if (value.ADMIN_BOOTSTRAP_USERNAME || value.ADMIN_BOOTSTRAP_EMAIL || value.ADMIN_BOOTSTRAP_PASSWORD) {
    context.addIssue({
      code: "custom",
      path: ["ADMIN_BOOTSTRAP_ENABLED"],
      message: "remove bootstrap credentials or explicitly enable the one-time bootstrap command",
    });
  }
  const mediaStorageFields = [
    value.MEDIA_STORAGE_ENDPOINT, value.MEDIA_STORAGE_BUCKET, value.MEDIA_STORAGE_ACCESS_KEY_ID,
    value.MEDIA_STORAGE_SECRET_ACCESS_KEY, value.MEDIA_PUBLIC_BASE_URL,
  ];
  const configuredMediaStorageFields = mediaStorageFields.filter(Boolean).length;
  if (configuredMediaStorageFields !== 0 && configuredMediaStorageFields !== mediaStorageFields.length) {
    context.addIssue({ code: "custom", path: ["MEDIA_STORAGE_ENDPOINT"],
      message: "configure the S3 endpoint, bucket, access key, secret key and public base URL together" });
  }
  if (value.MEDIA_STORAGE_ENDPOINT && value.NODE_ENV === "production" && !value.MEDIA_STORAGE_ENDPOINT.startsWith("https://")) {
    context.addIssue({ code: "custom", path: ["MEDIA_STORAGE_ENDPOINT"], message: "production media storage endpoints must use HTTPS" });
  }
  if (value.MEDIA_PUBLIC_BASE_URL && value.NODE_ENV === "production" && !value.MEDIA_PUBLIC_BASE_URL.startsWith("https://")) {
    context.addIssue({ code: "custom", path: ["MEDIA_PUBLIC_BASE_URL"], message: "production public media URLs must use HTTPS" });
  }
  if (value.MEDIA_PUBLIC_BASE_URL) {
    const publicUrl = new URL(value.MEDIA_PUBLIC_BASE_URL);
    if (publicUrl.search || publicUrl.hash) {
      context.addIssue({ code: "custom", path: ["MEDIA_PUBLIC_BASE_URL"], message: "public media base URL cannot include a query string or fragment" });
    }
  }
  if (value.NODE_ENV === "production" && value.DATABASE_SSL_MODE !== "verify-full") {
    context.addIssue({ code: "custom", path: ["DATABASE_SSL_MODE"], message: "production requires verified database TLS" });
  }
});

export type AppConfig = z.infer<typeof schema>;

export function parseConfig(environment: Record<string, string | undefined>): AppConfig {
  const result = schema.safeParse(environment);
  if (!result.success) {
    const summary = result.error.issues
      .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid backend configuration: ${summary}`);
  }
  return result.data;
}

export function loadConfig(): AppConfig {
  return parseConfig(process.env);
}
