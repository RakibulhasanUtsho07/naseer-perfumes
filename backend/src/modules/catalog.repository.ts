import type { Pool, QueryResultRow } from "pg";
import type { z } from "zod";

import { notFound } from "../http/errors.js";
import { catalogQuerySchema } from "./catalog.schemas.js";

type CatalogQuery = z.infer<typeof catalogQuerySchema>;
type Database = Pick<Pool, "query">;

type ProductRow = QueryResultRow & {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string | null;
  short_description_en: string | null;
  short_description_bn: string | null;
  fragrance_family: string | null;
  category_slug: string | null;
  category_name_en: string | null;
  category_name_bn: string | null;
  variant_id: string;
  sku: string;
  size_ml: number | null;
  price_paisa: string;
  stock_available: number;
  primary_image_url: string | null;
  primary_image_alt_en: string | null;
};

function safeMoney(value: string): number {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Invalid stored product amount.");
  return amount;
}

function filterSql(query: CatalogQuery): { where: string; values: unknown[] } {
  const clauses = ["p.status = 'published'", "p.deleted_at IS NULL"];
  const values: unknown[] = [];

  if (query.category) {
    values.push(query.category);
    clauses.push(`c.slug = $${values.length}`);
  }
  if (query.family) {
    values.push(query.family);
    clauses.push(`p.fragrance_family = $${values.length}`);
  }
  if (query.minPricePaisa !== undefined) {
    values.push(query.minPricePaisa);
    clauses.push(`v.price_paisa >= $${values.length}`);
  }
  if (query.maxPricePaisa !== undefined) {
    values.push(query.maxPricePaisa);
    clauses.push(`v.price_paisa <= $${values.length}`);
  }
  if (query.q) {
    values.push(`%${query.q}%`);
    const parameter = `$${values.length}`;
    clauses.push(`(
      p.name_en ILIKE ${parameter}
      OR p.name_bn ILIKE ${parameter}
      OR p.slug ILIKE ${parameter}
      OR p.short_description_en ILIKE ${parameter}
      OR COALESCE(p.fragrance_family, '') ILIKE ${parameter}
      OR EXISTS (
        SELECT 1
        FROM product_notes pn
        WHERE pn.product_id = p.id
          AND (pn.name_en ILIKE ${parameter} OR pn.name_bn ILIKE ${parameter})
      )
      OR EXISTS (
        SELECT 1 FROM UNNEST(p.tags) AS tag WHERE tag ILIKE ${parameter}
      )
    )`);
  }

  return { where: clauses.join(" AND "), values };
}

const joins = `
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id AND c.is_active = TRUE
  JOIN LATERAL (
    SELECT pv.id, pv.sku, pv.size_ml, pv.price_paisa, pv.stock_on_hand, pv.stock_reserved
    FROM product_variants pv
    WHERE pv.product_id = p.id AND pv.is_active = TRUE
    ORDER BY pv.is_default DESC, pv.position ASC, pv.created_at ASC
    LIMIT 1
  ) v ON TRUE
  LEFT JOIN LATERAL (
    SELECT pm.url, pm.alt_text_en
    FROM product_media pm
    WHERE pm.product_id = p.id AND pm.asset_kind = 'image' AND pm.is_active = TRUE
    ORDER BY pm.is_primary DESC, pm.position ASC
    LIMIT 1
  ) m ON TRUE
`;

const sortSql: Record<CatalogQuery["sort"], string> = {
  popular: "p.sales_count DESC, p.published_at DESC, p.id",
  newest: "p.published_at DESC, p.id",
  price_asc: "v.price_paisa ASC, p.id",
  price_desc: "v.price_paisa DESC, p.id",
};

export type ProductCard = {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string | null;
  shortDescriptionEn: string | null;
  shortDescriptionBn: string | null;
  fragranceFamily: string | null;
  category: { slug: string; nameEn: string; nameBn: string | null } | null;
  variant: { id: string; sku: string; sizeMl: number | null; pricePaisa: number; stockAvailable: number };
  primaryImage: { url: string; altEn: string | null } | null;
};

function toProductCard(row: ProductRow): ProductCard {
  return {
    id: row.id,
    slug: row.slug,
    nameEn: row.name_en,
    nameBn: row.name_bn,
    shortDescriptionEn: row.short_description_en,
    shortDescriptionBn: row.short_description_bn,
    fragranceFamily: row.fragrance_family,
    category: row.category_slug && row.category_name_en
      ? { slug: row.category_slug, nameEn: row.category_name_en, nameBn: row.category_name_bn }
      : null,
    variant: {
      id: row.variant_id,
      sku: row.sku,
      sizeMl: row.size_ml,
      pricePaisa: safeMoney(row.price_paisa),
      stockAvailable: row.stock_available,
    },
    primaryImage: row.primary_image_url
      ? { url: row.primary_image_url, altEn: row.primary_image_alt_en }
      : null,
  };
}

export async function listProducts(database: Database, query: CatalogQuery): Promise<{
  items: ProductCard[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}> {
  const filters = filterSql(query);
  const count = await database.query<{ total: string } & QueryResultRow>(
    `SELECT COUNT(DISTINCT p.id)::TEXT AS total ${joins} WHERE ${filters.where}`,
    filters.values,
  );
  const totalItems = Number(count.rows[0]?.total ?? "0");
  const values = [...filters.values, query.limit, (query.page - 1) * query.limit];

  const result = await database.query<ProductRow>(`
    SELECT
      p.id, p.slug, p.name_en, p.name_bn,
      p.short_description_en, p.short_description_bn, p.fragrance_family,
      c.slug AS category_slug, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
      v.id AS variant_id, v.sku, v.size_ml, v.price_paisa::TEXT AS price_paisa,
      (v.stock_on_hand - v.stock_reserved)::INT AS stock_available,
      m.url AS primary_image_url, m.alt_text_en AS primary_image_alt_en
    ${joins}
    WHERE ${filters.where}
    ORDER BY ${sortSql[query.sort]}
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `, values);

  return {
    items: result.rows.map(toProductCard),
    page: query.page,
    pageSize: query.limit,
    totalItems,
    totalPages: Math.ceil(totalItems / query.limit),
  };
}

export async function listCategories(database: Database): Promise<Array<{
  id: string; slug: string; nameEn: string; nameBn: string | null; productCount: number;
}>> {
  const result = await database.query<{
    id: string; slug: string; name_en: string; name_bn: string | null; product_count: number;
  } & QueryResultRow>(`
    SELECT c.id, c.slug, c.name_en, c.name_bn, COUNT(DISTINCT p.id)::INT AS product_count
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id AND p.status = 'published' AND p.deleted_at IS NULL
    WHERE c.is_active = TRUE
    GROUP BY c.id, c.slug, c.name_en, c.name_bn, c.position
    ORDER BY c.position, c.name_en
  `);

  return result.rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    nameEn: row.name_en,
    nameBn: row.name_bn,
    productCount: row.product_count,
  }));
}

export async function getProductBySlug(database: Database, slug: string): Promise<{
  product: ProductCard & {
    descriptionEn: string | null; descriptionBn: string | null; concentration: string | null;
    gender: string | null; manufacturer: string | null; model3dUrl: string | null;
    tags: string[]; publishedAt: Date | null;
  };
  variants: Array<{ id: string; sku: string; sizeMl: number | null; pricePaisa: number; stockAvailable: number; isDefault: boolean }>;
  media: Array<{ id: string; kind: "image" | "model_3d"; url: string; altEn: string | null; altBn: string | null; position: number }>;
  notes: Array<{ stage: "top" | "heart" | "base"; nameEn: string; nameBn: string | null; position: number }>;
}> {
  const result = await database.query<ProductRow & QueryResultRow & {
    description_en: string | null; description_bn: string | null; concentration: string | null;
    gender: string | null; manufacturer: string | null; model_3d_url: string | null;
    tags: string[]; published_at: Date | null;
  }>(`
    SELECT
      p.id, p.slug, p.name_en, p.name_bn, p.short_description_en, p.short_description_bn,
      p.description_en, p.description_bn, p.fragrance_family, p.concentration, p.gender,
      p.manufacturer, p.model_3d_url, p.tags, p.published_at,
      c.slug AS category_slug, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
      v.id AS variant_id, v.sku, v.size_ml, v.price_paisa::TEXT AS price_paisa,
      (v.stock_on_hand - v.stock_reserved)::INT AS stock_available,
      m.url AS primary_image_url, m.alt_text_en AS primary_image_alt_en
    ${joins}
    WHERE p.slug = $1 AND p.status = 'published' AND p.deleted_at IS NULL
    LIMIT 1
  `, [slug]);

  const row = result.rows[0];
  if (!row) throw notFound("This fragrance is not available.");

  const [variants, media, notes] = await Promise.all([
    database.query<{
      id: string; sku: string; size_ml: number | null; price_paisa: string;
      stock_available: number; is_default: boolean;
    } & QueryResultRow>(`
      SELECT id, sku, size_ml, price_paisa::TEXT AS price_paisa,
        (stock_on_hand - stock_reserved)::INT AS stock_available, is_default
      FROM product_variants WHERE product_id = $1 AND is_active = TRUE
      ORDER BY is_default DESC, position, created_at
    `, [row.id]),
    database.query<{
      id: string; asset_kind: "image" | "model_3d"; url: string;
      alt_text_en: string | null; alt_text_bn: string | null; position: number;
    } & QueryResultRow>(`
      SELECT id, asset_kind, url, alt_text_en, alt_text_bn, position
      FROM product_media WHERE product_id = $1 AND is_active = TRUE
      ORDER BY is_primary DESC, position
    `, [row.id]),
    database.query<{
      stage: "top" | "heart" | "base"; name_en: string; name_bn: string | null; position: number;
    } & QueryResultRow>(`
      SELECT stage, name_en, name_bn, position
      FROM product_notes WHERE product_id = $1
      ORDER BY CASE stage WHEN 'top' THEN 1 WHEN 'heart' THEN 2 ELSE 3 END, position
    `, [row.id]),
  ]);

  return {
    product: {
      ...toProductCard(row),
      descriptionEn: row.description_en,
      descriptionBn: row.description_bn,
      concentration: row.concentration,
      gender: row.gender,
      manufacturer: row.manufacturer,
      model3dUrl: row.model_3d_url,
      tags: row.tags ?? [],
      publishedAt: row.published_at,
    },
    variants: variants.rows.map((item) => ({
      id: item.id, sku: item.sku, sizeMl: item.size_ml, pricePaisa: safeMoney(item.price_paisa),
      stockAvailable: item.stock_available, isDefault: item.is_default,
    })),
    media: media.rows.map((item) => ({
      id: item.id, kind: item.asset_kind, url: item.url, altEn: item.alt_text_en,
      altBn: item.alt_text_bn, position: item.position,
    })),
    notes: notes.rows.map((item) => ({
      stage: item.stage, nameEn: item.name_en, nameBn: item.name_bn, position: item.position,
    })),
  };
}
