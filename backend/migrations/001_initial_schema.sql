-- Naseer Perfumes production data model foundation.
-- Money is stored as integer paisa (BDT x 100); never use floating-point money.

CREATE TYPE publication_status AS ENUM ('draft', 'published', 'archived');
CREATE TYPE customer_status AS ENUM ('active', 'blocked', 'pending_verification');
CREATE TYPE admin_role AS ENUM ('owner', 'manager');
CREATE TYPE order_status AS ENUM ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned');
CREATE TYPE payment_status AS ENUM ('pending', 'initiated', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded');
CREATE TYPE payment_method AS ENUM ('bkash', 'nagad', 'rocket', 'card', 'cod', 'manual');
CREATE TYPE shipment_status AS ENUM ('pending', 'booked', 'picked_up', 'in_transit', 'delivered', 'failed', 'returned');
CREATE TYPE review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE coupon_discount_type AS ENUM ('percentage', 'fixed_paisa');
CREATE TYPE fragrance_note_stage AS ENUM ('top', 'heart', 'base');
CREATE TYPE media_asset_kind AS ENUM ('image', 'model_3d');

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120),
  description_en TEXT,
  description_bn TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT categories_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  name_en VARCHAR(180) NOT NULL,
  name_bn VARCHAR(180),
  short_description_en VARCHAR(500),
  short_description_bn VARCHAR(500),
  description_en TEXT,
  description_bn TEXT,
  fragrance_family VARCHAR(80),
  concentration VARCHAR(40),
  gender VARCHAR(40),
  manufacturer VARCHAR(180),
  model_3d_url TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  status publication_status NOT NULL DEFAULT 'draft',
  sales_count BIGINT NOT NULL DEFAULT 0 CHECK (sales_count >= 0),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT products_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT published_products_require_timestamp CHECK (status <> 'published' OR published_at IS NOT NULL)
);

CREATE TABLE product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku VARCHAR(80) NOT NULL UNIQUE,
  size_ml NUMERIC(8, 2),
  price_paisa BIGINT NOT NULL CHECK (price_paisa > 0),
  compare_at_price_paisa BIGINT CHECK (compare_at_price_paisa IS NULL OR compare_at_price_paisa >= price_paisa),
  stock_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (stock_on_hand >= 0),
  stock_reserved INTEGER NOT NULL DEFAULT 0 CHECK (stock_reserved >= 0 AND stock_reserved <= stock_on_hand),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT product_variant_size_positive CHECK (size_ml IS NULL OR size_ml > 0)
);
CREATE INDEX product_variants_product_idx ON product_variants(product_id, is_active, position);
CREATE UNIQUE INDEX product_variants_one_default_idx ON product_variants(product_id) WHERE is_default = TRUE AND is_active = TRUE;

CREATE TABLE product_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  asset_kind media_asset_kind NOT NULL DEFAULT 'image',
  url TEXT NOT NULL,
  alt_text_en VARCHAR(300),
  alt_text_bn VARCHAR(300),
  mime_type VARCHAR(100),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX product_media_product_idx ON product_media(product_id, is_active, position);
CREATE UNIQUE INDEX product_media_one_primary_image_idx ON product_media(product_id)
  WHERE is_primary = TRUE AND asset_kind = 'image' AND is_active = TRUE;

CREATE TABLE product_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  stage fragrance_note_stage NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100),
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX product_notes_product_idx ON product_notes(product_id, stage, position);

CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(180) NOT NULL,
  email VARCHAR(254),
  phone_e164 VARCHAR(20),
  password_hash TEXT,
  status customer_status NOT NULL DEFAULT 'pending_verification',
  email_verified_at TIMESTAMPTZ,
  phone_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT customers_contact_required CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)
);
CREATE UNIQUE INDEX customers_email_active_unique_idx ON customers(LOWER(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX customers_phone_active_unique_idx ON customers(phone_e164) WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  label VARCHAR(60),
  recipient_name VARCHAR(180) NOT NULL,
  phone_e164 VARCHAR(20) NOT NULL,
  address_line_1 VARCHAR(300) NOT NULL,
  address_line_2 VARCHAR(300),
  area VARCHAR(120),
  city VARCHAR(120) NOT NULL,
  district VARCHAR(120) NOT NULL,
  postal_code VARCHAR(20),
  country_code CHAR(2) NOT NULL DEFAULT 'BD' CHECK (country_code = 'BD'),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX customer_addresses_customer_idx ON customer_addresses(customer_id);

CREATE TABLE customer_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_agent_hash TEXT,
  ip_hash TEXT
);
CREATE INDEX customer_sessions_active_idx ON customer_sessions(customer_id, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_hash TEXT NOT NULL,
  purpose VARCHAR(40) NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX otp_challenges_lookup_idx ON otp_challenges(destination_hash, purpose, expires_at) WHERE consumed_at IS NULL;

CREATE TABLE admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(80) NOT NULL UNIQUE,
  email VARCHAR(254) NOT NULL,
  password_hash TEXT NOT NULL,
  role admin_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX admin_users_email_unique_idx ON admin_users(LOWER(email));

CREATE TABLE admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX admin_sessions_active_idx ON admin_sessions(admin_user_id, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  guest_token_hash TEXT UNIQUE,
  currency CHAR(3) NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT carts_owner_required CHECK ((customer_id IS NOT NULL) <> (guest_token_hash IS NOT NULL))
);
CREATE INDEX carts_customer_idx ON carts(customer_id) WHERE customer_id IS NOT NULL;

CREATE TABLE cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(cart_id, product_variant_id)
);

CREATE TABLE coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(60) NOT NULL UNIQUE,
  discount_type coupon_discount_type NOT NULL,
  discount_value BIGINT NOT NULL CHECK (discount_value > 0),
  minimum_order_paisa BIGINT NOT NULL DEFAULT 0 CHECK (minimum_order_paisa >= 0),
  maximum_discount_paisa BIGINT CHECK (maximum_discount_paisa IS NULL OR maximum_discount_paisa > 0),
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  maximum_uses INTEGER CHECK (maximum_uses IS NULL OR maximum_uses > 0),
  per_customer_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_customer_limit > 0),
  total_uses INTEGER NOT NULL DEFAULT 0 CHECK (total_uses >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coupon_dates_valid CHECK (expires_at > starts_at),
  CONSTRAINT coupon_percentage_valid CHECK (discount_type <> 'percentage' OR discount_value <= 100)
);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(32) NOT NULL UNIQUE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  status order_status NOT NULL DEFAULT 'pending',
  payment_status payment_status NOT NULL DEFAULT 'pending',
  payment_method payment_method NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
  customer_name VARCHAR(180) NOT NULL,
  customer_email VARCHAR(254),
  customer_phone_e164 VARCHAR(20) NOT NULL,
  shipping_address_snapshot JSONB NOT NULL,
  billing_address_snapshot JSONB,
  subtotal_paisa BIGINT NOT NULL CHECK (subtotal_paisa >= 0),
  discount_paisa BIGINT NOT NULL DEFAULT 0 CHECK (discount_paisa >= 0),
  shipping_paisa BIGINT NOT NULL DEFAULT 0 CHECK (shipping_paisa >= 0),
  tax_paisa BIGINT NOT NULL DEFAULT 0 CHECK (tax_paisa >= 0),
  total_paisa BIGINT NOT NULL CHECK (total_paisa >= 0),
  coupon_id UUID REFERENCES coupons(id) ON DELETE SET NULL,
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  customer_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX orders_customer_created_idx ON orders(customer_id, created_at DESC);
CREATE INDEX orders_status_created_idx ON orders(status, created_at DESC);

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
  sku_snapshot VARCHAR(80) NOT NULL,
  product_name_en_snapshot VARCHAR(180) NOT NULL,
  product_name_bn_snapshot VARCHAR(180),
  size_ml_snapshot NUMERIC(8, 2),
  unit_price_paisa BIGINT NOT NULL CHECK (unit_price_paisa >= 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  line_total_paisa BIGINT NOT NULL CHECK (line_total_paisa >= 0)
);
CREATE INDEX order_items_order_idx ON order_items(order_id);

CREATE TABLE coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(coupon_id, order_id)
);
CREATE INDEX coupon_redemptions_customer_idx ON coupon_redemptions(coupon_id, customer_id);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  method payment_method NOT NULL,
  status payment_status NOT NULL DEFAULT 'pending',
  amount_paisa BIGINT NOT NULL CHECK (amount_paisa >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
  provider VARCHAR(60),
  provider_transaction_id VARCHAR(180),
  provider_reference VARCHAR(180),
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  paid_at TIMESTAMPTZ,
  failure_code VARCHAR(100),
  failure_message_safe VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX payments_provider_transaction_unique_idx
  ON payments(provider, provider_transaction_id)
  WHERE provider IS NOT NULL AND provider_transaction_id IS NOT NULL;
CREATE INDEX payments_order_created_idx ON payments(order_id, created_at DESC);

CREATE TABLE shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  courier_provider VARCHAR(80) NOT NULL,
  courier_consignment_id VARCHAR(180),
  tracking_url TEXT,
  status shipment_status NOT NULL DEFAULT 'pending',
  cod_amount_paisa BIGINT NOT NULL DEFAULT 0 CHECK (cod_amount_paisa >= 0),
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ,
  provider_metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX shipments_order_idx ON shipments(order_id);
CREATE UNIQUE INDEX shipments_courier_reference_unique_idx
  ON shipments(courier_provider, courier_consignment_id)
  WHERE courier_consignment_id IS NOT NULL;

CREATE TABLE inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  movement_type VARCHAR(40) NOT NULL CHECK (movement_type IN ('received', 'reserved', 'released', 'sold', 'adjusted', 'returned')),
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  reference_type VARCHAR(40),
  reference_id UUID,
  note TEXT,
  created_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX inventory_movements_variant_idx ON inventory_movements(product_variant_id, created_at DESC);

CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title VARCHAR(160),
  review_text TEXT NOT NULL,
  status review_status NOT NULL DEFAULT 'pending',
  moderated_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX reviews_product_public_idx ON reviews(product_id, created_at DESC) WHERE status = 'approved';

CREATE TABLE newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(254) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'unsubscribed')),
  confirmation_token_hash TEXT,
  subscribed_at TIMESTAMPTZ,
  unsubscribed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX newsletter_email_unique_idx ON newsletter_subscribers(LOWER(email));

CREATE TABLE site_settings (
  key VARCHAR(120) PRIMARY KEY,
  value JSONB NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  action VARCHAR(120) NOT NULL,
  resource_type VARCHAR(80) NOT NULL,
  resource_id UUID,
  request_id VARCHAR(64),
  changes JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX admin_audit_logs_created_idx ON admin_audit_logs(created_at DESC);
CREATE INDEX admin_audit_logs_actor_idx ON admin_audit_logs(admin_user_id, created_at DESC);

CREATE TABLE idempotency_keys (
  key VARCHAR(120) PRIMARY KEY,
  scope VARCHAR(100) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  response_status SMALLINT,
  response_body JSONB,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idempotency_keys_expiry_idx ON idempotency_keys(expires_at);

CREATE TABLE api_rate_limit_buckets (
  bucket_key CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0)
);
CREATE INDEX api_rate_limit_window_idx ON api_rate_limit_buckets(window_started_at);

CREATE INDEX products_public_category_idx ON products(category_id, published_at DESC)
  WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX products_public_family_idx ON products(fragrance_family)
  WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX products_public_search_name_idx ON products(LOWER(name_en), LOWER(slug))
  WHERE status = 'published' AND deleted_at IS NULL;
