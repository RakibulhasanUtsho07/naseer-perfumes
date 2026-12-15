-- Owner-controlled Manager invitations. Raw invite tokens are never stored.
CREATE TABLE admin_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  invited_by_admin_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_invitations_terminal_state_check
    CHECK (accepted_at IS NULL OR revoked_at IS NULL),
  CONSTRAINT admin_invitations_expiry_check
    CHECK (expires_at > created_at)
);

CREATE UNIQUE INDEX admin_invitations_pending_username_unique_idx
  ON admin_invitations (LOWER(username))
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE UNIQUE INDEX admin_invitations_pending_email_unique_idx
  ON admin_invitations (LOWER(email))
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE INDEX admin_invitations_inviter_created_idx
  ON admin_invitations (invited_by_admin_id, created_at DESC);
