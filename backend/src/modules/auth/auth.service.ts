import { timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import { ApiError, badRequest } from "../../http/errors.js";
import type { AppConfig } from "../../config/env.js";
import {
  ACCESS_TOKEN_TTL,
  createAccessToken,
  generateOtp,
  generateRefreshToken,
  hashOpaqueToken,
  hashPassword,
  keyedHash,
  verifyAccessToken,
  verifyPassword,
  type AccessIdentity,
} from "./auth.security.js";

export type OtpPurpose = "verify_email" | "verify_phone" | "password_reset";
export type OtpChannel = "email" | "sms";
export type OtpDeliveryMessage = {
  destination: string;
  channel: OtpChannel;
  code: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
};
export interface OtpDelivery {
  send(message: OtpDeliveryMessage): Promise<void>;
}

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;
type CustomerRow = QueryResultRow & {
  id: string;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  password_hash: string | null;
  status: "active" | "blocked" | "pending_verification";
  email_verified_at: Date | null;
  phone_verified_at: Date | null;
};
type SessionRow = QueryResultRow & {
  session_id: string;
  customer_id: string;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  email_verified_at: Date | null;
  phone_verified_at: Date | null;
};

type Contact =
  | { channel: "email"; destination: string }
  | { channel: "phone"; destination: string };

const OTP_TTL_SECONDS = 600;
const OTP_MAX_ATTEMPTS = 5;
const OTP_WINDOW_MINUTES = 15;
const OTP_MAX_REQUESTS_PER_WINDOW = 3;
const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_MAX_FAILURES = 5;
const SESSION_TTL_DAYS = 30;

async function inTransaction<T>(
  database: Database,
  callback: (client: Transaction) => Promise<T>,
): Promise<T> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    try {
      const result = await callback(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}

export function normalizeContact(input: string): Contact {
  const value = input.trim();
  if (value.includes("@")) {
    const email = value.toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw badRequest("Enter a valid email address or Bangladeshi mobile number.");
    }
    return { channel: "email", destination: email };
  }

  const phone = value.startsWith("01") ? `+880${value.slice(1)}` : value;
  if (!/^\+8801[3-9]\d{8}$/.test(phone)) {
    throw badRequest("Enter a valid email address or Bangladeshi mobile number.");
  }
  return { channel: "phone", destination: phone };
}

function contactSelector(contact: Contact): { sql: string; value: string } {
  return contact.channel === "email"
    ? { sql: "LOWER(email) = $1", value: contact.destination }
    : { sql: "phone_e164 = $1", value: contact.destination };
}

function publicCustomer(customer: CustomerRow) {
  return {
    id: customer.id,
    fullName: customer.full_name,
    email: customer.email,
    phone: customer.phone_e164,
    status: customer.status,
    emailVerified: customer.email_verified_at !== null,
    phoneVerified: customer.phone_verified_at !== null,
  };
}

function authResult(customer: CustomerRow, sessionId: string, config: AppConfig) {
  const identity: AccessIdentity = { customerId: customer.id, sessionId };
  return {
    accessToken: createAccessToken(identity, config.AUTH_ACCESS_TOKEN_SECRET),
    tokenType: "Bearer" as const,
    expiresIn: ACCESS_TOKEN_TTL,
    customer: publicCustomer(customer),
  };
}

function metadataHash(secret: string, value: string | undefined, purpose: string): string | null {
  return value ? keyedHash(secret, purpose, value.slice(0, 512)) : null;
}

export async function registerCustomer(
  database: Database,
  input: { fullName: string; email?: string | undefined; phone?: string | undefined; password: string },
) {
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    throw badRequest("Name must contain 2 to 120 characters.");
  }

  const email = input.email?.trim().toLowerCase() || null;
  const phone = input.phone ? normalizeContact(input.phone) : null;
  if (phone && phone.channel !== "phone") {
    throw badRequest("Phone must be a Bangladeshi mobile number.");
  }
  if (!email && !phone) {
    throw badRequest("Provide an email address or Bangladeshi mobile number.");
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw badRequest("Enter a valid email address.");
  }

  const passwordHash = await hashPassword(input.password);
  try {
    const result = await database.query<CustomerRow>(`
      INSERT INTO customers (full_name, email, phone_e164, password_hash, status)
      VALUES ($1, $2, $3, $4, 'pending_verification')
      RETURNING id, full_name, email, phone_e164, password_hash, status, email_verified_at, phone_verified_at
    `, [fullName, email, phone?.destination ?? null, passwordHash]);
    const customer = result.rows[0];
    if (!customer) throw new Error("Database did not return the registered customer.");

    return {
      customer: publicCustomer(customer),
      verificationRequired: true,
      nextStep: "/api/v1/auth/otp/request",
      verificationChannels: [
        ...(email ? ["email"] : []),
        ...(phone ? ["sms"] : []),
      ],
    };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      throw new ApiError(409, "ACCOUNT_ALREADY_EXISTS", "An account already uses one of these contact details.");
    }
    throw error;
  }
}

export async function requestOtp(
  database: Database,
  config: AppConfig,
  delivery: OtpDelivery | undefined,
  destinationInput: string,
  purpose: OtpPurpose,
): Promise<{ accepted: true }> {
  if (!delivery) {
    throw new ApiError(503, "OTP_DELIVERY_NOT_CONFIGURED", "Email or SMS delivery is not configured yet.");
  }

  const contact = normalizeContact(destinationInput);
  if (purpose === "verify_email" && contact.channel !== "email") {
    throw badRequest("Email verification requires an email address.");
  }
  if (purpose === "verify_phone" && contact.channel !== "phone") {
    throw badRequest("Phone verification requires a Bangladeshi mobile number.");
  }

  const destinationHash = keyedHash(config.OTP_HASH_SECRET, "otp-destination", contact.destination);
  const code = generateOtp();
  const codeHash = keyedHash(config.OTP_HASH_SECRET, "otp-code", `${destinationHash}:${purpose}:${code}`);

  const outcome = await inTransaction(database, async (client) => {
    const selector = contactSelector(contact);
    const customerResult = await client.query<{ id: string; status: string } & QueryResultRow>(
      `SELECT id, status FROM customers WHERE ${selector.sql} AND deleted_at IS NULL LIMIT 1 FOR UPDATE`,
      [selector.value],
    );
    const customer = customerResult.rows[0];
    const eligible = Boolean(customer) &&
      customer?.status !== "blocked" &&
      (purpose !== "password_reset" || customer?.status === "active");

    const rate = await client.query<{ request_count: number } & QueryResultRow>(`
      INSERT INTO otp_rate_limit_buckets (destination_hash, purpose, window_started_at, request_count)
      VALUES ($1, $2, NOW(), 1)
      ON CONFLICT (destination_hash, purpose) DO UPDATE
      SET
        window_started_at = CASE
          WHEN otp_rate_limit_buckets.window_started_at <= NOW() - ($3::INT * INTERVAL '1 minute')
          THEN NOW() ELSE otp_rate_limit_buckets.window_started_at
        END,
        request_count = CASE
          WHEN otp_rate_limit_buckets.window_started_at <= NOW() - ($3::INT * INTERVAL '1 minute')
          THEN 1 ELSE otp_rate_limit_buckets.request_count + 1
        END
      RETURNING request_count
    `, [destinationHash, purpose, OTP_WINDOW_MINUTES]);

    const requestCount = rate.rows[0]?.request_count ?? OTP_MAX_REQUESTS_PER_WINDOW + 1;
    if (requestCount > OTP_MAX_REQUESTS_PER_WINDOW) {
      return { throttled: true, challengeId: null };
    }
    if (!eligible) return { throttled: false, challengeId: null };

    await client.query(`
      UPDATE otp_challenges
      SET consumed_at = NOW()
      WHERE destination_hash = $1 AND purpose = $2 AND consumed_at IS NULL
    `, [destinationHash, purpose]);

    const challenge = await client.query<{ id: string } & QueryResultRow>(`
      INSERT INTO otp_challenges (destination_hash, purpose, code_hash, expires_at)
      VALUES ($1, $2, $3, NOW() + ($4::INT * INTERVAL '1 second'))
      RETURNING id
    `, [destinationHash, purpose, codeHash, OTP_TTL_SECONDS]);

    return { throttled: false, challengeId: challenge.rows[0]?.id ?? null };
  });

  if (outcome.throttled) {
    throw new ApiError(429, "OTP_RATE_LIMITED", "Too many verification codes were requested. Try again later.");
  }

  if (outcome.challengeId) {
    try {
      await delivery.send({
        destination: contact.destination,
        channel: contact.channel === "email" ? "email" : "sms",
        code,
        purpose,
        expiresInSeconds: OTP_TTL_SECONDS,
      });
    } catch {
      await database.query("UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1", [outcome.challengeId]);
      throw new ApiError(503, "OTP_DELIVERY_FAILED", "The verification message could not be delivered. Try again later.");
    }
  }

  // Same response for unknown destinations and eligible accounts to reduce account enumeration.
  return { accepted: true };
}

export async function verifyOtp(
  database: Database,
  config: AppConfig,
  input: { destination: string; purpose: OtpPurpose; code: string; newPassword?: string | undefined },
): Promise<{ verified: true; customerId: string }> {
  const contact = normalizeContact(input.destination);
  if (input.purpose === "verify_email" && contact.channel !== "email") {
    throw badRequest("Email verification requires an email address.");
  }
  if (input.purpose === "verify_phone" && contact.channel !== "phone") {
    throw badRequest("Phone verification requires a Bangladeshi mobile number.");
  }
  if (!/^\d{6}$/.test(input.code)) throw badRequest("Enter the six-digit verification code.");
  if (input.purpose === "password_reset" && !input.newPassword) {
    throw badRequest("A new password is required for password reset.");
  }
  if (input.purpose !== "password_reset" && input.newPassword !== undefined) {
    throw badRequest("A new password is only accepted for password reset.");
  }

  const newPasswordHash = input.newPassword ? await hashPassword(input.newPassword) : null;
  const destinationHash = keyedHash(config.OTP_HASH_SECRET, "otp-destination", contact.destination);
  const expectedHash = keyedHash(config.OTP_HASH_SECRET, "otp-code", `${destinationHash}:${input.purpose}:${input.code}`);

  const customerId = await inTransaction(database, async (client) => {
    const challenges = await client.query<{ id: string; code_hash: string; attempts: number } & QueryResultRow>(`
      SELECT id, code_hash, attempts
      FROM otp_challenges
      WHERE destination_hash = $1 AND purpose = $2
        AND consumed_at IS NULL AND expires_at > NOW()
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE
    `, [destinationHash, input.purpose]);

    const challenge = challenges.rows[0];
    if (!challenge || challenge.attempts >= OTP_MAX_ATTEMPTS) {
      if (challenge) await client.query("UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1", [challenge.id]);
      return null;
    }

    const expected = Buffer.from(challenge.code_hash, "hex");
    const supplied = Buffer.from(expectedHash, "hex");
    const matched = expected.length === supplied.length && timingSafeEqual(expected, supplied);
    if (!matched) {
      const nextAttempts = challenge.attempts + 1;
      await client.query(
        "UPDATE otp_challenges SET attempts = attempts + 1, consumed_at = CASE WHEN attempts + 1 >= $2::INT THEN NOW() ELSE consumed_at END WHERE id = $1::UUID",
        [challenge.id, OTP_MAX_ATTEMPTS],
      );
      return null;
    }

    const selector = contactSelector(contact);
    const customerResult = await client.query<{ id: string; status: string } & QueryResultRow>(
      `SELECT id, status FROM customers WHERE ${selector.sql} AND deleted_at IS NULL LIMIT 1 FOR UPDATE`,
      [selector.value],
    );
    const customer = customerResult.rows[0];
    if (!customer || customer.status === "blocked") {
      await client.query("UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1", [challenge.id]);
      return null;
    }

    await client.query("UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1", [challenge.id]);

    if (input.purpose === "verify_email") {
      await client.query(`
        UPDATE customers
        SET email_verified_at = NOW(),
            status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END,
            updated_at = NOW()
        WHERE id = $1
      `, [customer.id]);
    } else if (input.purpose === "verify_phone") {
      await client.query(`
        UPDATE customers
        SET phone_verified_at = NOW(),
            status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END,
            updated_at = NOW()
        WHERE id = $1
      `, [customer.id]);
    } else {
      if (!newPasswordHash) return null;
      await client.query(
        "UPDATE customers SET password_hash = $1, updated_at = NOW() WHERE id = $2",
        [newPasswordHash, customer.id],
      );
      await client.query(
        "UPDATE customer_sessions SET revoked_at = NOW() WHERE customer_id = $1 AND revoked_at IS NULL",
        [customer.id],
      );
    }

    return customer.id;
  });

  if (!customerId) {
    throw new ApiError(400, "OTP_INVALID_OR_EXPIRED", "The verification code is invalid or has expired.");
  }
  return { verified: true, customerId };
}

async function failedLoginCount(database: Database, key: string): Promise<number> {
  const result = await database.query<{ failed_count: number } & QueryResultRow>(
    "SELECT failed_count FROM auth_login_attempt_buckets WHERE bucket_key = $1 AND window_started_at > NOW() - ($2::INT * INTERVAL '1 minute')",
    [key, LOGIN_WINDOW_MINUTES],
  );
  return result.rows[0]?.failed_count ?? 0;
}

async function recordFailedLogin(database: Database, key: string): Promise<number> {
  const result = await database.query<{ failed_count: number } & QueryResultRow>(`
    INSERT INTO auth_login_attempt_buckets (bucket_key, window_started_at, failed_count)
    VALUES ($1, NOW(), 1)
    ON CONFLICT (bucket_key) DO UPDATE
    SET
      window_started_at = CASE
        WHEN auth_login_attempt_buckets.window_started_at <= NOW() - ($2::INT * INTERVAL '1 minute')
        THEN NOW() ELSE auth_login_attempt_buckets.window_started_at
      END,
      failed_count = CASE
        WHEN auth_login_attempt_buckets.window_started_at <= NOW() - ($2::INT * INTERVAL '1 minute')
        THEN 1 ELSE auth_login_attempt_buckets.failed_count + 1
      END
    RETURNING failed_count
  `, [key, LOGIN_WINDOW_MINUTES]);
  return result.rows[0]?.failed_count ?? LOGIN_MAX_FAILURES;
}

export async function loginCustomer(
  database: Database,
  config: AppConfig,
  input: { identifier: string; password: string },
  metadata: { ipAddress?: string | undefined; userAgent?: string | undefined },
) {
  const contact = normalizeContact(input.identifier);
  const selector = contactSelector(contact);
  const destinationHash = keyedHash(config.OTP_HASH_SECRET, "login-destination", contact.destination);
  const key = keyedHash(config.OTP_HASH_SECRET, "login-attempt", `${metadata.ipAddress ?? "unknown"}:${destinationHash}`);

  if (await failedLoginCount(database, key) >= LOGIN_MAX_FAILURES) {
    throw new ApiError(429, "LOGIN_RATE_LIMITED", "Too many unsuccessful sign-in attempts. Try again later.");
  }

  const result = await database.query<CustomerRow>(`
    SELECT id, full_name, email, phone_e164, password_hash, status, email_verified_at, phone_verified_at
    FROM customers
    WHERE ${selector.sql} AND deleted_at IS NULL
    LIMIT 1
  `, [selector.value]);
  const customer = result.rows[0];
  const passwordMatches = await verifyPassword(input.password, customer?.password_hash ?? null);
  const selectedContactVerified = customer
    ? contact.channel === "email"
      ? customer.email_verified_at !== null
      : customer.phone_verified_at !== null
    : false;

  if (!customer || !passwordMatches || customer.status !== "active" || !selectedContactVerified) {
    const failures = await recordFailedLogin(database, key);
    if (failures >= LOGIN_MAX_FAILURES) {
      throw new ApiError(429, "LOGIN_RATE_LIMITED", "Too many unsuccessful sign-in attempts. Try again later.");
    }
    throw new ApiError(401, "INVALID_CREDENTIALS", "The email/phone or password is incorrect.");
  }

  await database.query("DELETE FROM auth_login_attempt_buckets WHERE bucket_key = $1", [key]);

  const refreshToken = generateRefreshToken();
  // Serialize session creation with admin account blocking. If the block wins
  // the customer-row lock, this login re-check sees the blocked status; if login
  // wins, the subsequent block transaction revokes the newly created session.
  const session = await inTransaction(database, async (client) => {
    const currentResult = await client.query<CustomerRow>(`
      SELECT id, full_name, email, phone_e164, password_hash, status, email_verified_at, phone_verified_at
      FROM customers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE
    `, [customer.id]);
    const current = currentResult.rows[0];
    const contactVerified = current
      ? contact.channel === "email"
        ? current.email_verified_at !== null
        : current.phone_verified_at !== null
      : false;
    if (!current || current.status !== "active" || !contactVerified) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "The email/phone or password is incorrect.");
    }
    const created = await client.query<{ id: string } & QueryResultRow>(`
      INSERT INTO customer_sessions (
        customer_id, refresh_token_hash, expires_at, user_agent_hash, ip_hash
      )
      VALUES ($1, $2, NOW() + ($3::INT * INTERVAL '1 day'), $4, $5)
      RETURNING id
    `, [
      current.id,
      hashOpaqueToken(refreshToken),
      SESSION_TTL_DAYS,
      metadataHash(config.OTP_HASH_SECRET, metadata.userAgent, "user-agent"),
      metadataHash(config.OTP_HASH_SECRET, metadata.ipAddress, "ip-address"),
    ]);
    const sessionId = created.rows[0]?.id;
    if (!sessionId) throw new Error("Database did not return the customer session.");
    return { customer: current, sessionId };
  });

  return {
    ...authResult(session.customer, session.sessionId, config),
    refreshToken,
    refreshExpiresIn: SESSION_TTL_DAYS * 24 * 60 * 60,
  };
}

export async function refreshCustomerSession(
  database: Database,
  config: AppConfig,
  refreshToken: string | undefined,
  metadata: { ipAddress?: string | undefined; userAgent?: string | undefined },
) {
  if (!refreshToken || !/^[A-Za-z0-9_-]{64}$/.test(refreshToken)) {
    throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Please sign in again.");
  }

  const rotatedToken = generateRefreshToken();
  const session = await inTransaction(database, async (client) => {
    const result = await client.query<SessionRow>(`
      SELECT
        cs.id AS session_id, c.id AS customer_id, c.full_name, c.email, c.phone_e164,
        c.email_verified_at, c.phone_verified_at
      FROM customer_sessions cs
      JOIN customers c ON c.id = cs.customer_id
      WHERE cs.refresh_token_hash = $1
        AND cs.revoked_at IS NULL
        AND cs.expires_at > NOW()
        AND c.status = 'active' AND c.deleted_at IS NULL
      LIMIT 1
      FOR UPDATE OF cs
    `, [hashOpaqueToken(refreshToken)]);
    const row = result.rows[0];
    if (!row) return null;

    await client.query(`
      UPDATE customer_sessions
      SET refresh_token_hash = $1,
          expires_at = NOW() + ($2::INT * INTERVAL '1 day'),
          user_agent_hash = $3,
          ip_hash = $4
      WHERE id = $5
    `, [
      hashOpaqueToken(rotatedToken),
      SESSION_TTL_DAYS,
      metadataHash(config.OTP_HASH_SECRET, metadata.userAgent, "user-agent"),
      metadataHash(config.OTP_HASH_SECRET, metadata.ipAddress, "ip-address"),
      row.session_id,
    ]);

    return {
      sessionId: row.session_id,
      customer: {
        id: row.customer_id,
        full_name: row.full_name,
        email: row.email,
        phone_e164: row.phone_e164,
        password_hash: null,
        status: "active" as const,
        email_verified_at: row.email_verified_at,
        phone_verified_at: row.phone_verified_at,
      } satisfies CustomerRow,
    };
  });

  if (!session) throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Please sign in again.");

  return {
    ...authResult(session.customer, session.sessionId, config),
    refreshToken: rotatedToken,
    refreshExpiresIn: SESSION_TTL_DAYS * 24 * 60 * 60,
  };
}

export async function authenticateCustomer(
  database: Pick<Pool, "query">,
  config: AppConfig,
  authorization: string | undefined,
): Promise<{ identity: AccessIdentity; customer: CustomerRow }> {
  const token = authorization?.match(/^Bearer ([A-Za-z0-9._-]+)$/)?.[1];
  if (!token) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Sign in to continue.");

  const identity = verifyAccessToken(token, config.AUTH_ACCESS_TOKEN_SECRET);
  const result = await database.query<CustomerRow>(`
    SELECT c.id, c.full_name, c.email, c.phone_e164, c.password_hash,
      c.status, c.email_verified_at, c.phone_verified_at
    FROM customer_sessions cs
    JOIN customers c ON c.id = cs.customer_id
    WHERE cs.id = $1 AND c.id = $2
      AND cs.revoked_at IS NULL AND cs.expires_at > NOW()
      AND c.status = 'active' AND c.deleted_at IS NULL
    LIMIT 1
  `, [identity.sessionId, identity.customerId]);
  const customer = result.rows[0];
  if (!customer) throw new ApiError(401, "SESSION_REVOKED_OR_EXPIRED", "Please sign in again.");
  return { identity, customer };
}

export async function logoutCustomer(
  database: Pick<Pool, "query">,
  identity: AccessIdentity,
): Promise<void> {
  await database.query(
    "UPDATE customer_sessions SET revoked_at = NOW() WHERE id = $1 AND customer_id = $2 AND revoked_at IS NULL",
    [identity.sessionId, identity.customerId],
  );
}
