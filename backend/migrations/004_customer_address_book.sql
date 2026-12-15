-- Repair any legacy duplicate defaults before enforcing the one-default rule.
WITH ranked_defaults AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY customer_id
           ORDER BY created_at ASC, id ASC
         ) AS position
  FROM customer_addresses
  WHERE is_default = TRUE
)
UPDATE customer_addresses AS addresses
SET is_default = FALSE, updated_at = NOW()
FROM ranked_defaults
WHERE addresses.id = ranked_defaults.id
  AND ranked_defaults.position > 1;

CREATE UNIQUE INDEX IF NOT EXISTS customer_addresses_single_default_unique_idx
  ON customer_addresses(customer_id)
  WHERE is_default = TRUE;
