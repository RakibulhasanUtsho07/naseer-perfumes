import type { Pool, PoolClient, QueryResultRow } from "pg";

import { ApiError } from "../../http/errors.js";
import {
  generateRefreshToken,
  hashOpaqueToken,
  hashPassword,
  keyedHash,
} from "../auth/auth.security.js";

type Database = Pick<Pool, "query" | "connect">;
type ReadDatabase = Pick<Pool, "query">;
type Transaction = Pick<PoolClient, "query" | "release">;

type InvitationRow = QueryResultRow & {
  id: string;
  username: string;
  email: string;
  invited_by_admin_id: string;
  expires_at: Date;
  accepted_at: Date | null;
  revoked_at: Date | null;
};

type ManagerRow = QueryResultRow & {
  id: string;
  username: string;
  email: string;
  role: "owner" | "manager";
  is_active: boolean;
  last_login_at: Date | null;
  created_at: Date;
};

const INVITATION_TTL_HOURS = 48;
const ACCEPT_WINDOW_MINUTES = 15;
const ACCEPT_MAX_FAILURES = 8;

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

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

async function invitationFailureCount(database: ReadDatabase, key: string): Promise<number> {
  const result = await database.query<{ failed_count: number } & QueryResultRow>(
    "SELECT failed_count FROM auth_login_attempt_buckets " +
    "WHERE bucket_key = $1 AND window_started_at > NOW() - ($2::INT * INTERVAL '1 minute')",
    [key, ACCEPT_WINDOW_MINUTES],
  );
  return result.rows[0]?.failed_count ?? 0;
}

async function recordInvitationFailure(database: ReadDatabase, key: string): Promise<void> {
  await database.query(
    "INSERT INTO auth_login_attempt_buckets (bucket_key, window_started_at, failed_count) " +
    "VALUES ($1, NOW(), 1) ON CONFLICT (bucket_key) DO UPDATE SET " +
    "window_started_at = CASE WHEN auth_login_attempt_buckets.window_started_at <= " +
    "NOW() - ($2::INT * INTERVAL '1 minute') THEN NOW() ELSE auth_login_attempt_buckets.window_started_at END, " +
    "failed_count = CASE WHEN auth_login_attempt_buckets.window_started_at <= " +
    "NOW() - ($2::INT * INTERVAL '1 minute') THEN 1 ELSE auth_login_attempt_buckets.failed_count + 1 END",
    [key, ACCEPT_WINDOW_MINUTES],
  );
}

export async function listAdminTeam(database: ReadDatabase) {
  const result = await database.query<ManagerRow>(
    "SELECT id, username, email, role, is_active, last_login_at, created_at " +
    "FROM admin_users ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, created_at ASC, id ASC",
  );
  return result.rows.map((row) => ({
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    isActive: row.is_active,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  }));
}

export async function createManagerInvitation(
  database: Database,
  inviterAdminId: string,
  input: { username: string; email: string },
) {
  const username = input.username.trim().toLowerCase();
  const email = input.email.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(username)) {
    throw new ApiError(400, "INVALID_MANAGER_USERNAME", "The Manager username is invalid.");
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, "INVALID_MANAGER_EMAIL", "The Manager email address is invalid.");
  }

  const invitationToken = generateRefreshToken();
  const tokenHash = hashOpaqueToken(invitationToken);

  try {
    const invitation = await inTransaction(database, async (client) => {
      await client.query(
        "UPDATE admin_invitations SET revoked_at = NOW() " +
        "WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at <= NOW()",
      );
      const existingAdmin = await client.query(
        "SELECT id FROM admin_users WHERE LOWER(username) = $1 OR LOWER(email) = $2 LIMIT 1",
        [username, email],
      );
      if (existingAdmin.rows.length > 0) {
        throw new ApiError(409, "ADMIN_IDENTITY_ALREADY_EXISTS", "An admin account already uses this username or email.");
      }

      const inserted = await client.query<{
        id: string;
        username: string;
        email: string;
        expires_at: Date;
      } & QueryResultRow>(
        "INSERT INTO admin_invitations " +
        "(username, email, token_hash, invited_by_admin_id, expires_at) " +
        "VALUES ($1, $2, $3, $4, NOW() + ($5::INT * INTERVAL '1 hour')) " +
        "RETURNING id, username, email, expires_at",
        [username, email, tokenHash, inviterAdminId, INVITATION_TTL_HOURS],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("Database did not return the Manager invitation.");

      await client.query(
        "INSERT INTO admin_audit_logs " +
        "(admin_user_id, action, resource_type, resource_id, changes) " +
        "VALUES ($1, 'manager_invitation_created', 'admin_invitation', $2, $3::JSONB)",
        [inviterAdminId, row.id, JSON.stringify({ username, email })],
      );
      return row;
    });
    return {
      invitation: {
        id: invitation.id,
        username: invitation.username,
        email: invitation.email,
        expiresAt: invitation.expires_at,
      },
      invitationToken,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "MANAGER_INVITATION_ALREADY_PENDING", "A pending invitation already exists for this username or email.");
    }
    throw error;
  }
}

export async function acceptManagerInvitation(
  database: Database,
  otpHashSecret: string,
  input: { invitationToken: string; password: string },
  ipAddress: string | undefined,
) {
  if (!/^[A-Za-z0-9_-]{64}$/.test(input.invitationToken)) {
    throw new ApiError(400, "ADMIN_INVITATION_INVALID", "The invitation is invalid, expired or already used.");
  }
  if (input.password.length < 16 || input.password.length > 128) {
    throw new ApiError(400, "INVALID_MANAGER_PASSWORD", "Use a 16–128 character Manager password.");
  }

  const attemptKey = keyedHash(
    otpHashSecret,
    "manager-invitation-accept-ip",
    ipAddress ?? "unknown",
  );
  if (await invitationFailureCount(database, attemptKey) >= ACCEPT_MAX_FAILURES) {
    throw new ApiError(429, "ADMIN_INVITATION_RATE_LIMITED", "Too many invalid invitation attempts. Please try again later.");
  }

  const passwordHash = await hashPassword(input.password);
  try {
    const manager = await inTransaction(database, async (client) => {
      const invitationResult = await client.query<InvitationRow>(
        "SELECT id, username, email, invited_by_admin_id, expires_at, accepted_at, revoked_at " +
        "FROM admin_invitations WHERE token_hash = $1 FOR UPDATE",
        [hashOpaqueToken(input.invitationToken)],
      );
      const invitation = invitationResult.rows[0];
      if (
        !invitation ||
        invitation.accepted_at !== null ||
        invitation.revoked_at !== null ||
        invitation.expires_at.getTime() <= Date.now()
      ) {
        throw new ApiError(400, "ADMIN_INVITATION_INVALID", "The invitation is invalid, expired or already used.");
      }

      const created = await client.query<{
        id: string;
        username: string;
        email: string;
      } & QueryResultRow>(
        "INSERT INTO admin_users (username, email, password_hash, role) " +
        "VALUES ($1, $2, $3, 'manager') RETURNING id, username, email",
        [invitation.username, invitation.email, passwordHash],
      );
      const newManager = created.rows[0];
      if (!newManager) throw new Error("Database did not return the Manager account.");

      const accepted = await client.query(
        "UPDATE admin_invitations SET accepted_at = NOW() " +
        "WHERE id = $1 AND accepted_at IS NULL AND revoked_at IS NULL",
        [invitation.id],
      );
      if (accepted.rowCount !== 1) {
        throw new ApiError(409, "ADMIN_INVITATION_ALREADY_USED", "The invitation has already been used.");
      }

      await client.query(
        "INSERT INTO admin_audit_logs " +
        "(admin_user_id, action, resource_type, resource_id, changes) " +
        "VALUES ($1, 'manager_invitation_accepted', 'admin_invitation', $2, $3::JSONB)",
        [newManager.id, invitation.id, JSON.stringify({ invitedByAdminId: invitation.invited_by_admin_id })],
      );
      return newManager;
    });

    await database.query("DELETE FROM auth_login_attempt_buckets WHERE bucket_key = $1", [attemptKey]);
    return { ...manager, role: "manager" as const };
  } catch (error) {
    if (error instanceof ApiError && error.code === "ADMIN_INVITATION_INVALID") {
      await recordInvitationFailure(database, attemptKey);
    }
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "ADMIN_IDENTITY_ALREADY_EXISTS", "An admin account already uses this username or email.");
    }
    throw error;
  }
}

export async function revokeManagerInvitation(
  database: Database,
  actorAdminId: string,
  invitationId: string,
) {
  return inTransaction(database, async (client) => {
    const result = await client.query<InvitationRow>(
      "SELECT id, username, email, invited_by_admin_id, expires_at, accepted_at, revoked_at " +
      "FROM admin_invitations WHERE id = $1 FOR UPDATE",
      [invitationId],
    );
    const invitation = result.rows[0];
    if (!invitation || invitation.accepted_at !== null || invitation.revoked_at !== null) {
      throw new ApiError(404, "MANAGER_INVITATION_NOT_FOUND", "The pending Manager invitation was not found.");
    }

    await client.query("UPDATE admin_invitations SET revoked_at = NOW() WHERE id = $1", [invitationId]);
    await client.query(
      "INSERT INTO admin_audit_logs " +
      "(admin_user_id, action, resource_type, resource_id, changes) " +
      "VALUES ($1, 'manager_invitation_revoked', 'admin_invitation', $2, $3::JSONB)",
      [actorAdminId, invitationId, JSON.stringify({ username: invitation.username, email: invitation.email })],
    );
    return { id: invitation.id, username: invitation.username, email: invitation.email, revoked: true };
  });
}

export async function deactivateManager(
  database: Database,
  actorAdminId: string,
  managerId: string,
) {
  return inTransaction(database, async (client) => {
    const selected = await client.query<ManagerRow>(
      "SELECT id, username, email, role, is_active, last_login_at, created_at " +
      "FROM admin_users WHERE id = $1 AND role = 'manager' FOR UPDATE",
      [managerId],
    );
    const manager = selected.rows[0];
    if (!manager) {
      throw new ApiError(404, "MANAGER_NOT_FOUND", "The Manager account was not found.");
    }

    const sessions = await client.query(
      "UPDATE admin_sessions SET revoked_at = NOW() " +
      "WHERE admin_user_id = $1 AND revoked_at IS NULL RETURNING id",
      [managerId],
    );

    if (manager.is_active) {
      await client.query(
        "UPDATE admin_users SET is_active = FALSE, updated_at = NOW() WHERE id = $1",
        [managerId],
      );
      await client.query(
        "INSERT INTO admin_audit_logs " +
        "(admin_user_id, action, resource_type, resource_id, changes) " +
        "VALUES ($1, 'manager_deactivated', 'admin_user', $2, $3::JSONB)",
        [actorAdminId, managerId, JSON.stringify({ sessionsRevoked: sessions.rows.length })],
      );
    }

    return {
      manager: {
        id: manager.id,
        username: manager.username,
        email: manager.email,
        role: manager.role,
        isActive: false,
      },
      sessionsRevoked: sessions.rows.length,
    };
  });
}
