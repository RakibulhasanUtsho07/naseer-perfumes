import type { Pool, PoolClient, QueryResultRow } from "pg";

import { ApiError } from "../../http/errors.js";
import type { AppConfig } from "../../config/env.js";
import {
  createAdminAccessToken,
  generateRefreshToken,
  hashOpaqueToken,
  keyedHash,
  verifyAdminAccessToken,
  verifyPassword,
  type AdminAccessIdentity,
} from "../auth/auth.security.js";

export type AdminRole = "owner" | "manager";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

type AdminRow = QueryResultRow & {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  role: AdminRole;
  is_active: boolean;
};

type AdminSessionRow = QueryResultRow & {
  session_id: string;
  admin_id: string;
  username: string;
  email: string;
  role: AdminRole;
};

const SESSION_TTL_HOURS = 12;
const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_MAX_FAILURES = 5;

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

function publicAdmin(admin: Pick<AdminRow, "id" | "username" | "email" | "role">) {
  return {
    id: admin.id,
    username: admin.username,
    email: admin.email,
    role: admin.role,
  };
}

function sessionResult(
  admin: Pick<AdminRow, "id" | "username" | "email" | "role">,
  sessionId: string,
  refreshToken: string,
  config: AppConfig,
) {
  return {
    accessToken: createAdminAccessToken(
      { adminId: admin.id, sessionId },
      config.AUTH_ACCESS_TOKEN_SECRET,
    ),
    tokenType: "Bearer" as const,
    expiresIn: 15 * 60,
    refreshToken,
    refreshExpiresIn: SESSION_TTL_HOURS * 60 * 60,
    admin: publicAdmin(admin),
  };
}

async function failedCount(database: Pick<Pool, "query">, key: string): Promise<number> {
  const result = await database.query<{ failed_count: number } & QueryResultRow>(
    "SELECT failed_count FROM auth_login_attempt_buckets WHERE bucket_key = $1 AND window_started_at > NOW() - ($2::INT * INTERVAL '1 minute')",
    [key, LOGIN_WINDOW_MINUTES],
  );
  return result.rows[0]?.failed_count ?? 0;
}

async function recordFailure(database: Pick<Pool, "query">, key: string): Promise<number> {
  const result = await database.query<{ failed_count: number } & QueryResultRow>(
    "INSERT INTO auth_login_attempt_buckets (bucket_key, window_started_at, failed_count) " +
    "VALUES ($1, NOW(), 1) " +
    "ON CONFLICT (bucket_key) DO UPDATE SET " +
    "window_started_at = CASE WHEN auth_login_attempt_buckets.window_started_at <= NOW() - ($2::INT * INTERVAL '1 minute') THEN NOW() ELSE auth_login_attempt_buckets.window_started_at END, " +
    "failed_count = CASE WHEN auth_login_attempt_buckets.window_started_at <= NOW() - ($2::INT * INTERVAL '1 minute') THEN 1 ELSE auth_login_attempt_buckets.failed_count + 1 END " +
    "RETURNING failed_count",
    [key, LOGIN_WINDOW_MINUTES],
  );
  return result.rows[0]?.failed_count ?? LOGIN_MAX_FAILURES;
}

function sessionResultFromRow(
  admin: Pick<AdminSessionRow, "admin_id" | "session_id" | "username" | "email" | "role">,
  refreshToken: string,
  config: AppConfig,
) {
  return sessionResult({
    id: admin.admin_id,
    username: admin.username,
    email: admin.email,
    role: admin.role,
  }, admin.session_id, refreshToken, config);
}

export async function loginAdmin(
  database: Database,
  config: AppConfig,
  input: { identifier: string; password: string },
  metadata: { ipAddress?: string | undefined; userAgent?: string | undefined },
) {
  const identifier = input.identifier.trim().toLowerCase();
  const identifierHash = keyedHash(config.OTP_HASH_SECRET, "admin-login-identifier", identifier);
  const attemptKey = keyedHash(
    config.OTP_HASH_SECRET,
    "admin-login-attempt",
    (metadata.ipAddress ?? "unknown") + ":" + identifierHash,
  );

  if (await failedCount(database, attemptKey) >= LOGIN_MAX_FAILURES) {
    throw new ApiError(429, "ADMIN_LOGIN_RATE_LIMITED", "Too many unsuccessful admin sign-in attempts.");
  }

  const result = await database.query<AdminRow>(
    "SELECT id, username, email, password_hash, role, is_active " +
    "FROM admin_users WHERE LOWER(username) = $1 OR LOWER(email) = $1 LIMIT 1",
    [identifier],
  );
  const admin = result.rows[0];
  const passwordMatches = await verifyPassword(input.password, admin?.password_hash ?? null);

  if (!admin || !admin.is_active || !passwordMatches) {
    const failures = await recordFailure(database, attemptKey);
    if (failures >= LOGIN_MAX_FAILURES) {
      throw new ApiError(429, "ADMIN_LOGIN_RATE_LIMITED", "Too many unsuccessful admin sign-in attempts.");
    }
    throw new ApiError(401, "INVALID_ADMIN_CREDENTIALS", "The admin username/email or password is incorrect.");
  }

  await database.query("DELETE FROM auth_login_attempt_buckets WHERE bucket_key = $1", [attemptKey]);

  const refreshToken = generateRefreshToken();
  const session = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO admin_sessions (admin_user_id, refresh_token_hash, expires_at) " +
    "VALUES ($1, $2, NOW() + ($3::INT * INTERVAL '1 hour')) RETURNING id",
    [admin.id, hashOpaqueToken(refreshToken), SESSION_TTL_HOURS],
  );

  const sessionId = session.rows[0]?.id;
  if (!sessionId) throw new Error("Database did not return the admin session.");

  await database.query(
    "UPDATE admin_users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1",
    [admin.id],
  );
  await database.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id) " +
    "VALUES ($1, 'admin_login', 'admin_session', $2)",
    [admin.id, sessionId],
  );

  return sessionResult(admin, sessionId, refreshToken, config);
}

export async function refreshAdminSession(
  database: Database,
  config: AppConfig,
  refreshToken: string | undefined,
) {
  if (!refreshToken || !/^[A-Za-z0-9_-]{64}$/.test(refreshToken)) {
    throw new ApiError(401, "INVALID_ADMIN_REFRESH_TOKEN", "Please sign in again.");
  }

  const nextRefreshToken = generateRefreshToken();
  const adminSession = await inTransaction(database, async (client) => {
    const found = await client.query<AdminSessionRow>(
      "SELECT sessions.id AS session_id, admins.id AS admin_id, admins.username, admins.email, admins.role " +
      "FROM admin_sessions sessions " +
      "JOIN admin_users admins ON admins.id = sessions.admin_user_id " +
      "WHERE sessions.refresh_token_hash = $1 AND sessions.revoked_at IS NULL " +
      "AND sessions.expires_at > NOW() AND admins.is_active = TRUE " +
      "LIMIT 1 FOR UPDATE OF sessions",
      [hashOpaqueToken(refreshToken)],
    );

    const row = found.rows[0];
    if (!row) return null;

    await client.query(
      "UPDATE admin_sessions SET refresh_token_hash = $1, " +
      "expires_at = NOW() + ($2::INT * INTERVAL '1 hour') WHERE id = $3",
      [hashOpaqueToken(nextRefreshToken), SESSION_TTL_HOURS, row.session_id],
    );

    return row;
  });

  if (!adminSession) {
    throw new ApiError(401, "INVALID_ADMIN_REFRESH_TOKEN", "Please sign in again.");
  }

  return sessionResultFromRow(adminSession, nextRefreshToken, config);
}

export async function authenticateAdmin(
  database: Pick<Pool, "query">,
  config: AppConfig,
  authorization: string | undefined,
): Promise<{
  identity: AdminAccessIdentity;
  admin: Pick<AdminRow, "id" | "username" | "email" | "role">;
}> {
  const token = authorization?.match(/^Bearer ([A-Za-z0-9._-]+)$/)?.[1];
  if (!token) throw new ApiError(401, "ADMIN_AUTHENTICATION_REQUIRED", "Admin sign-in is required.");

  const identity = verifyAdminAccessToken(token, config.AUTH_ACCESS_TOKEN_SECRET);
  const result = await database.query<AdminRow>(
    "SELECT admins.id, admins.username, admins.email, admins.password_hash, admins.role, admins.is_active " +
    "FROM admin_sessions sessions " +
    "JOIN admin_users admins ON admins.id = sessions.admin_user_id " +
    "WHERE sessions.id = $1 AND admins.id = $2 AND sessions.revoked_at IS NULL " +
    "AND sessions.expires_at > NOW() AND admins.is_active = TRUE LIMIT 1",
    [identity.sessionId, identity.adminId],
  );

  const admin = result.rows[0];
  if (!admin) throw new ApiError(401, "ADMIN_SESSION_REVOKED_OR_EXPIRED", "Please sign in again.");

  return {
    identity,
    admin: publicAdmin(admin),
  };
}

export async function requireAdminRole(
  database: Pick<Pool, "query">,
  config: AppConfig,
  authorization: string | undefined,
  allowedRoles: readonly AdminRole[],
) {
  const result = await authenticateAdmin(database, config, authorization);
  if (!allowedRoles.includes(result.admin.role)) {
    throw new ApiError(403, "ADMIN_FORBIDDEN", "Your admin role cannot perform this action.");
  }
  return result;
}

export async function logoutAdmin(
  database: Pick<Pool, "query">,
  identity: AdminAccessIdentity,
): Promise<void> {
  await database.query(
    "UPDATE admin_sessions SET revoked_at = NOW() WHERE id = $1 AND admin_user_id = $2 AND revoked_at IS NULL",
    [identity.sessionId, identity.adminId],
  );
  await database.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id) " +
    "VALUES ($1, 'admin_logout', 'admin_session', $2)",
    [identity.adminId, identity.sessionId],
  );
}
