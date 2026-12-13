import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

const checkoutSettingsSchema = z.object({
  shippingFeePaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  taxRateBps: z.number().int().min(0).max(10_000),
  codEnabled: z.boolean(),
}).strict();

type CheckoutSettings = z.infer<typeof checkoutSettingsSchema>;

function parseStoredSettings(value: unknown): CheckoutSettings {
  const parsed = checkoutSettingsSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      503,
      "CHECKOUT_SETTINGS_INVALID",
      "The stored checkout settings are invalid. Ask the Owner to review them.",
    );
  }
  return parsed.data;
}

function parseRequestBody(body: unknown): CheckoutSettings {
  const parsed = checkoutSettingsSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest("The checkout settings request is invalid.", {
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}

async function inTransaction<T>(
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

async function readCheckoutSettings(
  database: Pick<Pool, "query">,
): Promise<CheckoutSettings | null> {
  const result = await database.query<{ value: unknown } & QueryResultRow>(
    "SELECT value FROM site_settings WHERE key = 'checkout_config' LIMIT 1",
  );
  const row = result.rows[0];
  return row ? parseStoredSettings(row.value) : null;
}

async function writeCheckoutSettings(
  database: Database,
  adminId: string,
  settings: CheckoutSettings,
): Promise<void> {
  await inTransaction(database, async (client) => {
    // Serialize even the first write, where no site_settings row exists yet.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('naseer'), hashtext('checkout-config'))",
    );
    const previous = await client.query<{ value: unknown } & QueryResultRow>(
      "SELECT value FROM site_settings WHERE key = 'checkout_config' FOR UPDATE",
    );
    await client.query(
      "INSERT INTO site_settings (key, value, is_public, updated_by_admin_id) " +
      "VALUES ('checkout_config', $1::JSONB, FALSE, $2) " +
      "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, is_public = FALSE, " +
      "updated_by_admin_id = EXCLUDED.updated_by_admin_id, updated_at = NOW()",
      [JSON.stringify(settings), adminId],
    );
    await client.query(
      "INSERT INTO admin_audit_logs " +
      "(admin_user_id, action, resource_type, resource_id, changes) " +
      "VALUES ($1, 'checkout_settings_updated', 'site_setting', NULL, $2::JSONB)",
      [adminId, JSON.stringify({
        before: previous.rows[0]?.value ?? null,
        after: settings,
      })],
    );
  });
}

export function createAdminSettingsRouter(
  database: Database,
  config: AppConfig,
): Router {
  const router = Router();

  router.get("/checkout", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), ["owner"]);
    const settings = await readCheckoutSettings(database);
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        configured: settings !== null,
        settings,
      },
    });
  });

  router.put("/checkout", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner"]);
    const settings = parseRequestBody(request.body);
    await writeCheckoutSettings(database, actor.admin.id, settings);
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        configured: true,
        settings,
      },
    });
  });

  return router;
}
