import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { authenticateCustomer } from "../auth/auth.service.js";
import { requireAdminRole } from "../admin/admin.service.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;
const roles = ["owner", "manager"] as const;

const reviewCreateSchema = z.object({
  productId: z.string().uuid(),
  orderNumber: z.string().trim().min(8).max(32),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(160).optional(),
  reviewText: z.string().trim().min(20).max(5_000),
}).strict();

const customerReviewListSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
}).strict();

const publicReviewListSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  rating: z.coerce.number().int().min(1).max(5).optional(),
}).strict();

const adminReviewListSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
  productId: z.string().uuid().optional(),
  search: z.string().trim().min(1).max(160).optional(),
}).strict();

const moderationSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  moderationNote: z.string().trim().max(500).nullable().optional(),
}).strict();

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw badRequest("The " + label + " is invalid.", {
      fields: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return result.data;
}

function uuid(value: string | undefined, label: string): string {
  const result = z.string().uuid().safeParse(value);
  if (!result.success) throw badRequest("The " + label + " is invalid.");
  return result.data;
}

function unique(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

async function transaction<T>(database: Database, callback: (client: Transaction) => Promise<T>): Promise<T> {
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

async function audit(
  client: Transaction,
  adminId: string,
  reviewId: string,
  changes: unknown,
): Promise<void> {
  await client.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id, changes) " +
    "VALUES ($1, 'review_moderated', 'review', $2, $3::JSONB)",
    [adminId, reviewId, JSON.stringify(changes)],
  );
}

export function createCustomerReviewsRouter(database: Database, config: AppConfig): Router {
  const router = Router();

  router.get("/", async (request, response) => {
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    const input = parse(customerReviewListSchema, request.query, "review list query");
    const count = await database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total FROM reviews WHERE customer_id = $1",
      [auth.identity.customerId],
    );
    const rows = await database.query(
      "SELECT reviews.id, reviews.product_id AS \"productId\", products.slug AS \"productSlug\", " +
      "products.name_en AS \"productNameEn\", reviews.rating, reviews.title, reviews.review_text AS \"reviewText\", " +
      "reviews.status::TEXT AS status, reviews.created_at AS \"createdAt\" " +
      "FROM reviews JOIN products ON products.id = reviews.product_id " +
      "WHERE reviews.customer_id = $1 ORDER BY reviews.created_at DESC, reviews.id DESC LIMIT $2 OFFSET $3",
      [auth.identity.customerId, input.limit, (input.page - 1) * input.limit],
    );
    const total = count.rows[0]?.total ?? 0;
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        reviews: rows.rows,
        pagination: { page: input.page, limit: input.limit, total, hasMore: input.page * input.limit < total },
      },
    });
  });

  router.post("/", async (request, response) => {
    const input = parse(reviewCreateSchema, request.body, "review");
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    try {
      const review = await transaction(database, async (client) => {
        const product = await client.query<{ id: string } & QueryResultRow>(
          "SELECT id FROM products WHERE id = $1 AND status = 'published' AND deleted_at IS NULL FOR KEY SHARE",
          [input.productId],
        );
        if (!product.rows[0]) throw new ApiError(404, "PRODUCT_NOT_FOUND", "The published product was not found.");

        const order = await client.query<{ id: string } & QueryResultRow>(
          "SELECT orders.id FROM orders " +
          "JOIN order_items ON order_items.order_id = orders.id " +
          "WHERE orders.customer_id = $1 AND orders.order_number = $2 " +
          "AND orders.status = 'delivered' AND order_items.product_id = $3 " +
          "LIMIT 1 FOR SHARE OF orders",
          [auth.identity.customerId, input.orderNumber, input.productId],
        );
        const orderId = order.rows[0]?.id;
        if (!orderId) {
          throw new ApiError(
            409,
            "DELIVERED_PURCHASE_REQUIRED",
            "A delivered order containing this product is required before submitting a review.",
          );
        }

        const created = await client.query(
          "INSERT INTO reviews (product_id, customer_id, order_id, rating, title, review_text) " +
          "VALUES ($1, $2, $3, $4, $5, $6) " +
          "RETURNING id, product_id AS \"productId\", order_id AS \"orderId\", rating, title, " +
          "review_text AS \"reviewText\", status::TEXT AS status, created_at AS \"createdAt\"",
          [input.productId, auth.identity.customerId, orderId, input.rating, input.title ?? null, input.reviewText],
        );
        const row = created.rows[0];
        if (!row) throw new Error("Review insert did not return a row.");
        return row;
      });
      response.status(201).json({ data: { review } });
    } catch (error) {
      if (unique(error)) {
        throw new ApiError(409, "REVIEW_ALREADY_EXISTS", "You have already reviewed this product.");
      }
      throw error;
    }
  });

  return router;
}

export function createPublicReviewsRouter(database: Pick<Pool, "query">): Router {
  const router = Router();

  router.get("/:slug/reviews", async (request, response) => {
    const slug = z.string().trim().min(2).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .safeParse(request.params.slug);
    if (!slug.success) throw badRequest("The product slug is invalid.");
    const input = parse(publicReviewListSchema, request.query, "public review query");
    const product = await database.query<{ id: string } & QueryResultRow>(
      "SELECT id FROM products WHERE slug = $1 AND status = 'published' AND deleted_at IS NULL LIMIT 1",
      [slug.data],
    );
    const productId = product.rows[0]?.id;
    if (!productId) throw new ApiError(404, "PRODUCT_NOT_FOUND", "The published product was not found.");

    const count = await database.query<{ total: number; average: string | null } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total, AVG(rating)::NUMERIC(3,2)::TEXT AS average " +
      "FROM reviews WHERE product_id = $1 AND status = 'approved'",
      [productId],
    );
    const rating = input.rating ?? null;
    const rows = await database.query(
      "SELECT id, rating, title, review_text AS \"reviewText\", created_at AS \"createdAt\", " +
      "(order_id IS NOT NULL) AS \"verifiedPurchase\" " +
      "FROM reviews WHERE product_id = $1 AND status = 'approved' AND ($2::SMALLINT IS NULL OR rating = $2) " +
      "ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4",
      [productId, rating, input.limit, (input.page - 1) * input.limit],
    );
    const aggregate = count.rows[0];
    const total = rating === null ? (aggregate?.total ?? 0) : (
      await database.query<{ total: number } & QueryResultRow>(
        "SELECT COUNT(*)::INT AS total FROM reviews WHERE product_id = $1 AND status = 'approved' AND rating = $2",
        [productId, rating],
      )
    ).rows[0]?.total ?? 0;

    response.json({
      data: {
        reviews: rows.rows,
        summary: {
          totalReviews: aggregate?.total ?? 0,
          averageRating: aggregate?.average === null || aggregate?.average === undefined ? null : Number(aggregate.average),
        },
        pagination: { page: input.page, limit: input.limit, total, hasMore: input.page * input.limit < total },
      },
    });
  });

  return router;
}

export function createAdminReviewsRouter(database: Database, config: AppConfig): Router {
  const router = Router();

  router.get("/", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(adminReviewListSchema, request.query, "admin review query");
    const search = input.search ? "%" + input.search.toLowerCase() + "%" : null;
    const where = "reviews.status = $1::review_status " +
      "AND ($2::UUID IS NULL OR reviews.product_id = $2::UUID) " +
      "AND ($3::TEXT IS NULL OR LOWER(products.name_en) LIKE $3 OR LOWER(COALESCE(reviews.title, '')) LIKE $3 " +
      "OR LOWER(reviews.review_text) LIKE $3 OR LOWER(COALESCE(customers.full_name, '')) LIKE $3)";
    const count = await database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total FROM reviews " +
      "JOIN products ON products.id = reviews.product_id " +
      "LEFT JOIN customers ON customers.id = reviews.customer_id WHERE " + where,
      [input.status, input.productId ?? null, search],
    );
    const rows = await database.query(
      "SELECT reviews.id, reviews.product_id AS \"productId\", products.slug AS \"productSlug\", " +
      "products.name_en AS \"productNameEn\", reviews.customer_id AS \"customerId\", " +
      "COALESCE(customers.full_name, 'Deleted customer') AS \"customerName\", " +
      "reviews.rating, reviews.title, reviews.review_text AS \"reviewText\", reviews.status::TEXT AS status, " +
      "reviews.moderation_note AS \"moderationNote\", reviews.created_at AS \"createdAt\" " +
      "FROM reviews JOIN products ON products.id = reviews.product_id " +
      "LEFT JOIN customers ON customers.id = reviews.customer_id WHERE " + where +
      " ORDER BY reviews.created_at ASC, reviews.id ASC LIMIT $4 OFFSET $5",
      [input.status, input.productId ?? null, search, input.limit, (input.page - 1) * input.limit],
    );
    const total = count.rows[0]?.total ?? 0;
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        reviews: rows.rows,
        pagination: { page: input.page, limit: input.limit, total, hasMore: input.page * input.limit < total },
      },
    });
  });

  router.patch("/:reviewId/moderation", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const id = uuid(request.params.reviewId, "review ID");
    const input = parse(moderationSchema, request.body, "review moderation");
    const review = await transaction(database, async (client) => {
      const selected = await client.query<{
        id: string;
        status: string;
        moderation_note: string | null;
      } & QueryResultRow>(
        "SELECT id, status::TEXT AS status, moderation_note FROM reviews WHERE id = $1 FOR UPDATE",
        [id],
      );
      const before = selected.rows[0];
      if (!before) throw new ApiError(404, "REVIEW_NOT_FOUND", "The review was not found.");
      const updated = await client.query(
        "UPDATE reviews SET status = $2::review_status, moderation_note = $3, " +
        "moderated_by_admin_id = $4, moderated_at = NOW() WHERE id = $1 " +
        "RETURNING id, status::TEXT AS status, moderation_note AS \"moderationNote\", " +
        "moderated_at AS \"moderatedAt\"",
        [id, input.status, input.moderationNote ?? null, actor.admin.id],
      );
      const row = updated.rows[0];
      if (!row) throw new Error("Review moderation update did not return a row.");
      await audit(client, actor.admin.id, id, {
        before: { status: before.status, moderationNote: before.moderation_note },
        after: { status: input.status, moderationNote: input.moderationNote ?? null },
      });
      return row;
    });
    response.json({ data: { review } });
  });

  return router;
}
