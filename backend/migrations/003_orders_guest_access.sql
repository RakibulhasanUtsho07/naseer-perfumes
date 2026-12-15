ALTER TABLE orders
  ADD COLUMN guest_access_token_hash CHAR(64);

CREATE UNIQUE INDEX orders_guest_access_token_order_unique_idx
  ON orders(order_number, guest_access_token_hash)
  WHERE guest_access_token_hash IS NOT NULL;

CREATE INDEX orders_guest_recent_idx
  ON orders(created_at DESC)
  WHERE customer_id IS NULL;
