CREATE TABLE order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status order_status,
  to_status order_status NOT NULL,
  actor_type VARCHAR(20) NOT NULL CHECK (actor_type IN ('system', 'admin')),
  changed_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  note VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX order_status_history_order_idx
  ON order_status_history (order_id, created_at ASC, id ASC);

INSERT INTO order_status_history (
  order_id, from_status, to_status, actor_type, note, created_at
)
SELECT
  id, NULL, status, 'system', 'Initial state recorded when order history was enabled', created_at
FROM orders;
