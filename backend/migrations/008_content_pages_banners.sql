CREATE TABLE content_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(160) NOT NULL UNIQUE,
  title_en VARCHAR(180) NOT NULL,
  title_bn VARCHAR(180) NOT NULL,
  excerpt_en VARCHAR(500),
  excerpt_bn VARCHAR(500),
  content_blocks JSONB NOT NULL DEFAULT '[]'::JSONB,
  meta_title_en VARCHAR(180),
  meta_title_bn VARCHAR(180),
  meta_description_en VARCHAR(320),
  meta_description_bn VARCHAR(320),
  status publication_status NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ,
  created_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT content_pages_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT content_pages_blocks_array CHECK (jsonb_typeof(content_blocks) = 'array'),
  CONSTRAINT content_pages_published_timestamp CHECK (status <> 'published' OR published_at IS NOT NULL)
);
CREATE INDEX content_pages_public_idx ON content_pages(slug) WHERE status = 'published';

CREATE TABLE homepage_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en VARCHAR(180) NOT NULL,
  title_bn VARCHAR(180) NOT NULL,
  subtitle_en VARCHAR(300),
  subtitle_bn VARCHAR(300),
  image_url TEXT NOT NULL,
  image_alt_en VARCHAR(300) NOT NULL,
  image_alt_bn VARCHAR(300),
  target_url TEXT,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT homepage_banners_date_window CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX homepage_banners_public_idx ON homepage_banners(position, starts_at, ends_at)
  WHERE is_active = TRUE;
