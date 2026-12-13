-- Destination-scoped OTP limits and identifier+IP-scoped password-attempt limits.
CREATE TABLE otp_rate_limit_buckets (
  destination_hash CHAR(64) NOT NULL,
  purpose VARCHAR(40) NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0),
  PRIMARY KEY (destination_hash, purpose)
);
CREATE INDEX otp_rate_limit_window_idx ON otp_rate_limit_buckets(window_started_at);

CREATE TABLE auth_login_attempt_buckets (
  bucket_key CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  failed_count INTEGER NOT NULL CHECK (failed_count > 0)
);
CREATE INDEX auth_login_attempt_window_idx ON auth_login_attempt_buckets(window_started_at);
