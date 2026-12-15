import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";

import { ApiError } from "../../http/errors.js";

function deriveScrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: SCRYPT_MAX_MEMORY,
    }, (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}
const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_MAX_MEMORY = 64 * 1024 * 1024;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const ISSUER = "naseer-perfumes-api";
const AUDIENCE = "naseer-perfumes-web";
const ADMIN_AUDIENCE = "naseer-perfumes-admin";

const tokenPayloadSchema = z.object({
  iss: z.literal(ISSUER),
  aud: z.enum([AUDIENCE, ADMIN_AUDIENCE]),
  sub: z.string().uuid(),
  sid: z.string().uuid(),
  iat: z.number().int().positive(),
  exp: z.number().int().positive(),
}).strict();

export type AccessIdentity = {
  customerId: string;
  sessionId: string;
};

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveScrypt(password, salt, SCRYPT_KEY_LENGTH);
  return [
    "scrypt",
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(password: string, encoded: string | null): Promise<boolean> {
  const parts = encoded?.split("$") ?? [];
  const validFormat =
    parts.length === 6 &&
    parts[0] === "scrypt" &&
    parts[1] === String(SCRYPT_N) &&
    parts[2] === String(SCRYPT_R) &&
    parts[3] === String(SCRYPT_P);

  const salt = validFormat ? Buffer.from(parts[4] ?? "", "base64url") : Buffer.alloc(16, 0x5a);
  const expected = validFormat ? Buffer.from(parts[5] ?? "", "base64url") : Buffer.alloc(SCRYPT_KEY_LENGTH);
  const actual = await deriveScrypt(password, salt, SCRYPT_KEY_LENGTH);

  return validFormat &&
    salt.length === 16 &&
    expected.length === SCRYPT_KEY_LENGTH &&
    timingSafeEqual(actual, expected);
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function keyedHash(secret: string, purpose: string, value: string): string {
  return createHmac("sha256", secret).update(`${purpose}\0${value}`, "utf8").digest("hex");
}

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function createAccessToken(
  identity: AccessIdentity,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  audience: typeof AUDIENCE | typeof ADMIN_AUDIENCE = AUDIENCE,
): string {
  const header = base64UrlJson({ alg: "HS256", typ: "JWT" });
  const payload = base64UrlJson({
    iss: ISSUER,
    aud: audience,
    sub: identity.customerId,
    sid: identity.sessionId,
    iat: nowSeconds,
    exp: nowSeconds + ACCESS_TOKEN_TTL_SECONDS,
  });
  const signingInput = `${header}.${payload}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

export function verifyAccessToken(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  audience: typeof AUDIENCE | typeof ADMIN_AUDIENCE = AUDIENCE,
): AccessIdentity {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "A valid access token is required.");
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "A valid access token is required.");
  }

  const signingInput = `${headerPart}.${payloadPart}`;
  const expected = createHmac("sha256", secret).update(signingInput).digest();
  let supplied: Buffer;
  try {
    supplied = Buffer.from(signaturePart, "base64url");
  } catch {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "A valid access token is required.");
  }
  if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "A valid access token is required.");
  }

  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(Buffer.from(headerPart, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
  } catch {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "A valid access token is required.");
  }

  if (
    typeof header !== "object" ||
    header === null ||
    !("alg" in header) ||
    header.alg !== "HS256" ||
    !("typ" in header) ||
    header.typ !== "JWT"
  ) {
    throw new ApiError(401, "INVALID_ACCESS_TOKEN", "A valid access token is required.");
  }

  const parsed = tokenPayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.aud !== audience || parsed.data.exp <= nowSeconds || parsed.data.iat > nowSeconds + 60) {
    throw new ApiError(401, "ACCESS_TOKEN_EXPIRED_OR_INVALID", "Please sign in again.");
  }

  return {
    customerId: parsed.data.sub,
    sessionId: parsed.data.sid,
  };
}

export type AdminAccessIdentity = { adminId: string; sessionId: string };

export function createAdminAccessToken(
  identity: AdminAccessIdentity,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  return createAccessToken(
    { customerId: identity.adminId, sessionId: identity.sessionId },
    secret,
    nowSeconds,
    ADMIN_AUDIENCE,
  );
}

export function verifyAdminAccessToken(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): AdminAccessIdentity {
  const identity = verifyAccessToken(token, secret, nowSeconds, ADMIN_AUDIENCE);
  return { adminId: identity.customerId, sessionId: identity.sessionId };
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export const ACCESS_TOKEN_TTL = ACCESS_TOKEN_TTL_SECONDS;
