-- Keep existing customer review data intact. If duplicate customer/product
-- reviews already exist, stop and require explicit owner reconciliation.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM reviews
    WHERE customer_id IS NOT NULL
    GROUP BY customer_id, product_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enable one-review-per-product: duplicate customer/product reviews exist.';
  END IF;
END $$;

ALTER TABLE reviews
  ADD COLUMN order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  ADD COLUMN moderation_note VARCHAR(500);

ALTER TABLE reviews
  ADD CONSTRAINT reviews_order_requires_customer
  CHECK (order_id IS NULL OR customer_id IS NOT NULL);

CREATE UNIQUE INDEX reviews_customer_product_unique_idx
  ON reviews(customer_id, product_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX reviews_moderation_queue_idx
  ON reviews(status, created_at ASC, id ASC);

ALTER TABLE newsletter_subscribers
  ADD COLUMN confirmation_expires_at TIMESTAMPTZ,
  ADD COLUMN unsubscribe_token_hash TEXT;

CREATE INDEX newsletter_pending_expiry_idx
  ON newsletter_subscribers(confirmation_expires_at)
  WHERE status = 'pending';
