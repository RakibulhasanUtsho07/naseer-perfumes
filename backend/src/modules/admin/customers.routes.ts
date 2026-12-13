import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

const roles = ["owner", "manager"] as const;
const customerStatus = z.enum(["active", "blocked"]);
const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(180).optional(),
  status: z.enum(["active", "blocked", "pending_verification"]).optional(),
}).strict();
const statusSchema = z.object({ status: customerStatus }).strict();

type CustomerRow = QueryResultRow & {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  orderCount: number;
  lastOrderAt: Date | null;
  lifetimeValuePaisa: string;
};

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw badRequest("The " + label + " is invalid.", {
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}

function uuid(value: string | undefined): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw badRequest("The customer ID is invalid.");
  return parsed.data;
}

async function transaction<T>(
  database: Database,
  callback: (client: Transaction) => Promise<T>,
): Promise<T> {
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
  customerId: string,
  changes: unknown,
): Promise<void> {
  await client.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id, changes) " +
    "VALUES ($1, 'customer_status_updated', 'customer', $2, $3::JSONB)",
    [adminId, customerId, JSON.stringify(changes)],
  );
}

const customerSelect = "c.id, c.full_name AS \"fullName\", c.email, c.phone_e164 AS phone, " +
  "c.status::TEXT AS status, c.email_verified_at AS \"emailVerifiedAt\", " +
  "c.phone_verified_at AS \"phoneVerifiedAt\", c.created_at AS \"createdAt\", " +
  "c.updated_at AS \"updatedAt\", COUNT(o.id)::INT AS \"orderCount\", " +
  "MAX(o.created_at) AS \"lastOrderAt\", COALESCE(SUM(o.total_paisa), 0)::TEXT AS \"lifetimeValuePaisa\"";

export function createAdminCustomersRouter(database: Database, config: AppConfig): Router {
  const router = Router();

  router.get("/", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(listSchema, request.query, "customer list query");
    const search = input.search ? "%" + input.search.toLowerCase() + "%" : null;
    const where = "c.deleted_at IS NULL " +
      "AND ($1::customer_status IS NULL OR c.status = $1::customer_status) " +
      "AND ($2::TEXT IS NULL OR LOWER(c.full_name) LIKE $2 OR LOWER(COALESCE(c.email, '')) LIKE $2 " +
      "OR COALESCE(c.phone_e164, '') LIKE $2)";
    const count = await database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total FROM customers c WHERE " + where,
      [input.status ?? null, search],
    );
    const rows = await database.query<CustomerRow>(
      "SELECT " + customerSelect + " FROM customers c " +
      "LEFT JOIN orders o ON o.customer_id = c.id WHERE " + where +
      " GROUP BY c.id ORDER BY c.created_at DESC, c.id DESC LIMIT $3 OFFSET $4",
      [input.status ?? null, search, input.limit, (input.page - 1) * input.limit],
    );
    const total = count.rows[0]?.total ?? 0;
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        customers: rows.rows,
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          hasMore: input.page * input.limit < total,
        },
      },
    });
  });

  router.get("/:customerId", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const id = uuid(request.params.customerId);
    const result = await database.query<CustomerRow>(
      "SELECT " + customerSelect + " FROM customers c " +
      "LEFT JOIN orders o ON o.customer_id = c.id " +
      "WHERE c.id = $1 AND c.deleted_at IS NULL GROUP BY c.id LIMIT 1",
      [id],
    );
    const customer = result.rows[0];
    if (!customer) throw new ApiError(404, "CUSTOMER_NOT_FOUND", "The customer was not found.");
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { customer } });
  });

  router.patch("/:customerId/status", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const id = uuid(request.params.customerId);
    const input = parse(statusSchema, request.body, "customer status update");
    const result = await transaction(database, async (client) => {
      const selected = await client.query<{
        id: string;
        status: string;
        email_verified_at: Date | null;
        phone_verified_at: Date | null;
      } & QueryResultRow>(
        "SELECT id, status::TEXT AS status, email_verified_at, phone_verified_at " +
        "FROM customers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      );
      const current = selected.rows[0];
      if (!current) throw new ApiError(404, "CUSTOMER_NOT_FOUND", "The customer was not found.");

      if (input.status === "active" &&
          current.email_verified_at === null && current.phone_verified_at === null) {
        throw new ApiError(
          409,
          "CUSTOMER_VERIFICATION_REQUIRED",
          "A customer must verify an email address or mobile number before the account can be activated.",
        );
      }

      if (current.status === input.status) {
        return { customerId: id, status: current.status, changed: false, revokedSessions: 0 };
      }

      await client.query(
        "UPDATE customers SET status = $2::customer_status, updated_at = NOW() WHERE id = $1",
        [id, input.status],
      );

      let revokedSessions = 0;
      if (input.status === "blocked") {
        const revoked = await client.query<{ id: string } & QueryResultRow>(
          "UPDATE customer_sessions SET revoked_at = NOW() " +
          "WHERE customer_id = $1 AND revoked_at IS NULL RETURNING id",
          [id],
        );
        revokedSessions = revoked.rows.length;
      }

      await audit(client, actor.admin.id, id, {
        before: current.status,
        after: input.status,
        revokedSessions,
      });
      return { customerId: id, status: input.status, changed: true, revokedSessions };
    });

    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  return router;
}
