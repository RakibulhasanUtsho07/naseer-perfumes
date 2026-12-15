import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

const roles = ["owner", "manager"] as const;
const codeSchema = z.string().trim().min(2).max(60)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
  .transform((value) => value.toUpperCase());
const dateSchema = z.string().datetime({ offset: true });
const positiveInteger = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

const couponCreateSchema = z.object({
  code: codeSchema,
  discountType: z.enum(["percentage", "fixed_paisa"]),
  discountValue: positiveInteger,
  minimumOrderPaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional().default(0),
  maximumDiscountPaisa: positiveInteger.nullable().optional(),
  startsAt: dateSchema,
  expiresAt: dateSchema,
  maximumUses: z.number().int().min(1).max(2_147_483_647).nullable().optional(),
  perCustomerLimit: z.number().int().min(1).max(2_147_483_647).optional().default(1),
  isActive: z.boolean().optional().default(true),
}).strict().superRefine((value, context) => {
  if (Date.parse(value.expiresAt) <= Date.parse(value.startsAt)) {
    context.addIssue({ code: "custom", path: ["expiresAt"], message: "Expiry must be later than the start time." });
  }
  if (value.discountType === "percentage" && value.discountValue > 100) {
    context.addIssue({ code: "custom", path: ["discountValue"], message: "Percentage discount cannot exceed 100." });
  }
});

const couponPatchSchema = z.object({
  code: codeSchema.optional(),
  discountType: z.enum(["percentage", "fixed_paisa"]).optional(),
  discountValue: positiveInteger.optional(),
  minimumOrderPaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  maximumDiscountPaisa: positiveInteger.nullable().optional(),
  startsAt: dateSchema.optional(),
  expiresAt: dateSchema.optional(),
  maximumUses: z.number().int().min(1).max(2_147_483_647).nullable().optional(),
  perCustomerLimit: z.number().int().min(1).max(2_147_483_647).optional(),
  isActive: z.boolean().optional(),
}).strict();

const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(60).optional(),
  isActive: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
}).strict();

type CouponRow = QueryResultRow & {
  id: string;
  code: string;
  discountType: "percentage" | "fixed_paisa";
  discountValue: string;
  minimumOrderPaisa: string;
  maximumDiscountPaisa: string | null;
  startsAt: Date | string;
  expiresAt: Date | string;
  maximumUses: number | null;
  perCustomerLimit: number;
  totalUses: number;
  isActive: boolean;
  createdAt: Date | string;
};

const returning = "id, code, discount_type AS \"discountType\", " +
  "discount_value::TEXT AS \"discountValue\", minimum_order_paisa::TEXT AS \"minimumOrderPaisa\", " +
  "maximum_discount_paisa::TEXT AS \"maximumDiscountPaisa\", starts_at AS \"startsAt\", " +
  "expires_at AS \"expiresAt\", maximum_uses AS \"maximumUses\", per_customer_limit AS \"perCustomerLimit\", " +
  "total_uses AS \"totalUses\", is_active AS \"isActive\", created_at AS \"createdAt\"";

function parse<T>(schema: z.ZodType<T>, body: unknown, name: string): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest("The " + name + " payload is invalid.", {
      fields: result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    });
  }
  return result.data;
}

function uuid(value: string | undefined): string {
  const result = z.string().uuid().safeParse(value);
  if (!result.success) throw badRequest("The coupon ID is invalid.");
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

async function audit(client: Transaction, adminId: string, action: string, couponId: string, changes: unknown): Promise<void> {
  await client.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id, changes) " +
    "VALUES ($1, $2, 'coupon', $3, $4::JSONB)",
    [adminId, action, couponId, JSON.stringify(changes)],
  );
}

function effectiveCoupon(row: CouponRow, patch: z.infer<typeof couponPatchSchema>) {
  return {
    code: patch.code ?? row.code,
    discountType: patch.discountType ?? row.discountType,
    discountValue: patch.discountValue ?? Number(row.discountValue),
    minimumOrderPaisa: patch.minimumOrderPaisa ?? Number(row.minimumOrderPaisa),
    maximumDiscountPaisa: patch.maximumDiscountPaisa === undefined
      ? (row.maximumDiscountPaisa === null ? null : Number(row.maximumDiscountPaisa))
      : patch.maximumDiscountPaisa,
    startsAt: patch.startsAt ?? new Date(row.startsAt).toISOString(),
    expiresAt: patch.expiresAt ?? new Date(row.expiresAt).toISOString(),
    maximumUses: patch.maximumUses === undefined ? row.maximumUses : patch.maximumUses,
    perCustomerLimit: patch.perCustomerLimit ?? row.perCustomerLimit,
    isActive: patch.isActive ?? row.isActive,
  };
}

export function createAdminCouponsRouter(database: Database, config: AppConfig): Router {
  const router = Router();

  router.get("/", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(listSchema, request.query, "coupon list query");
    const search = input.search ? "%" + input.search.toUpperCase() + "%" : null;
    const filter = "($1::BOOLEAN IS NULL OR is_active = $1) AND ($2::TEXT IS NULL OR code ILIKE $2)";
    const count = await database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total FROM coupons WHERE " + filter,
      [input.isActive ?? null, search],
    );
    const rows = await database.query<CouponRow>(
      "SELECT " + returning + " FROM coupons WHERE " + filter +
      " ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4",
      [input.isActive ?? null, search, input.limit, (input.page - 1) * input.limit],
    );
    const total = count.rows[0]?.total ?? 0;
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        coupons: rows.rows,
        pagination: { page: input.page, limit: input.limit, total, hasMore: input.page * input.limit < total },
      },
    });
  });

  router.post("/", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(couponCreateSchema, request.body, "coupon");
    try {
      const coupon = await transaction(database, async (client) => {
        const inserted = await client.query<CouponRow>(
          "INSERT INTO coupons (code, discount_type, discount_value, minimum_order_paisa, maximum_discount_paisa, " +
          "starts_at, expires_at, maximum_uses, per_customer_limit, is_active) " +
          "VALUES ($1, $2::coupon_discount_type, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING " + returning,
          [
            input.code, input.discountType, input.discountValue, input.minimumOrderPaisa,
            input.maximumDiscountPaisa ?? null, input.startsAt, input.expiresAt,
            input.maximumUses ?? null, input.perCustomerLimit, input.isActive,
          ],
        );
        const row = inserted.rows[0];
        if (!row) throw new Error("Coupon insert did not return a row.");
        await audit(client, actor.admin.id, "coupon_created", row.id, { before: null, after: input });
        return row;
      });
      response.status(201).json({ data: { coupon } });
    } catch (error) {
      if (unique(error)) throw new ApiError(409, "COUPON_CODE_ALREADY_EXISTS", "A coupon with this code already exists.");
      throw error;
    }
  });

  router.patch("/:couponId", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const id = uuid(request.params.couponId);
    const patch = parse(couponPatchSchema, request.body, "coupon update");
    if (Object.keys(patch).length === 0) throw badRequest("Provide at least one coupon field to update.");

    try {
      const coupon = await transaction(database, async (client) => {
        const selected = await client.query<CouponRow>(
          "SELECT " + returning + " FROM coupons WHERE id = $1 FOR UPDATE",
          [id],
        );
        const before = selected.rows[0];
        if (!before) throw new ApiError(404, "COUPON_NOT_FOUND", "The coupon was not found.");

        const validated = couponCreateSchema.safeParse(effectiveCoupon(before, patch));
        if (!validated.success) {
          throw badRequest("The resulting coupon configuration is invalid.", {
            fields: validated.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
          });
        }
        const next = validated.data;
        if (next.maximumUses !== undefined && next.maximumUses !== null && next.maximumUses < before.totalUses) {
          throw new ApiError(409, "COUPON_USES_ALREADY_EXCEED_LIMIT", "The usage limit cannot be lower than the number of completed redemptions.");
        }

        const updated = await client.query<CouponRow>(
          "UPDATE coupons SET code=$2, discount_type=$3::coupon_discount_type, discount_value=$4, " +
          "minimum_order_paisa=$5, maximum_discount_paisa=$6, starts_at=$7, expires_at=$8, " +
          "maximum_uses=$9, per_customer_limit=$10, is_active=$11 WHERE id=$1 RETURNING " + returning,
          [
            id, next.code, next.discountType, next.discountValue, next.minimumOrderPaisa,
            next.maximumDiscountPaisa ?? null, next.startsAt, next.expiresAt,
            next.maximumUses ?? null, next.perCustomerLimit, next.isActive,
          ],
        );
        const row = updated.rows[0];
        if (!row) throw new Error("Coupon update did not return a row.");
        await audit(client, actor.admin.id, "coupon_updated", id, {
          before,
          after: {
            code: next.code,
            discountType: next.discountType,
            discountValue: next.discountValue,
            minimumOrderPaisa: next.minimumOrderPaisa,
            maximumDiscountPaisa: next.maximumDiscountPaisa ?? null,
            startsAt: next.startsAt,
            expiresAt: next.expiresAt,
            maximumUses: next.maximumUses ?? null,
            perCustomerLimit: next.perCustomerLimit,
            isActive: next.isActive,
          },
        });
        return row;
      });
      response.json({ data: { coupon } });
    } catch (error) {
      if (unique(error)) throw new ApiError(409, "COUPON_CODE_ALREADY_EXISTS", "A coupon with this code already exists.");
      throw error;
    }
  });

  return router;
}
