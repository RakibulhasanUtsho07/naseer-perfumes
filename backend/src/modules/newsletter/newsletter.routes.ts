import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { keyedHash } from "../auth/auth.security.js";
import { requireAdminRole } from "../admin/admin.service.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

export type NewsletterConfirmationMessage = {
  email: string;
  confirmationToken: string;
  unsubscribeToken: string;
};
export interface NewsletterDelivery {
  sendConfirmation(message: NewsletterConfirmationMessage): Promise<void>;
}

const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(254).optional(),
  status: z.enum(["pending", "active", "unsubscribed"]).optional(),
}).strict();
const roles = ["owner", "manager"] as const;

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
  if (!parsed.success) throw badRequest("The subscriber ID is invalid.");
  return parsed.data;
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

function confirmationHash(config: AppConfig, token: string): string {
  return keyedHash(config.OTP_HASH_SECRET, "newsletter-confirmation", token);
}
function unsubscribeHash(config: AppConfig, token: string): string {
  return keyedHash(config.OTP_HASH_SECRET, "newsletter-unsubscribe", token);
}

function issueToken(): string {
  return randomBytes(32).toString("hex");
}

export function createPublicNewsletterRouter(
  database: Database,
  config: AppConfig,
  delivery?: NewsletterDelivery,
): Router {
  const router = Router();

  router.post("/subscribe", async (request, response) => {
    const email = parse(emailSchema, request.body && typeof request.body === "object" ? (request.body as { email?: unknown }).email : undefined, "newsletter email");
    if (!delivery) {
      throw new ApiError(503, "NEWSLETTER_DELIVERY_NOT_CONFIGURED", "Newsletter confirmation email delivery is not configured.");
    }

    const confirmationToken = issueToken();
    const unsubscribeToken = issueToken();
    const storedConfirmationHash = confirmationHash(config, confirmationToken);
    const storedUnsubscribeHash = unsubscribeHash(config, unsubscribeToken);

    const shouldSend = await transaction(database, async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtext('naseer-newsletter'), hashtext($1))",
        [email],
      );
      const selected = await client.query<{ id: string; status: string } & QueryResultRow>(
        "SELECT id, status FROM newsletter_subscribers WHERE LOWER(email) = $1 FOR UPDATE",
        [email],
      );
      const existing = selected.rows[0];
      if (existing?.status === "active") return false;

      if (existing) {
        await client.query(
          "UPDATE newsletter_subscribers SET status = 'pending', confirmation_token_hash = $2, " +
          "confirmation_expires_at = NOW() + INTERVAL '24 hours', unsubscribe_token_hash = $3, " +
          "subscribed_at = NULL, unsubscribed_at = NULL WHERE id = $1",
          [existing.id, storedConfirmationHash, storedUnsubscribeHash],
        );
      } else {
        await client.query(
          "INSERT INTO newsletter_subscribers (email, status, confirmation_token_hash, confirmation_expires_at, unsubscribe_token_hash) " +
          "VALUES ($1, 'pending', $2, NOW() + INTERVAL '24 hours', $3)",
          [email, storedConfirmationHash, storedUnsubscribeHash],
        );
      }
      return true;
    });

    if (shouldSend) {
      try {
        await delivery.sendConfirmation({ email, confirmationToken, unsubscribeToken });
      } catch {
        throw new ApiError(503, "NEWSLETTER_DELIVERY_FAILED", "The confirmation message could not be sent. Please retry the subscription request.");
      }
    }

    response.setHeader("Cache-Control", "no-store");
    response.status(202).json({
      data: { message: "If this address can be subscribed, confirmation instructions will be sent." },
    });
  });

  router.post("/confirm", async (request, response) => {
    const input = parse(z.object({ token: tokenSchema }).strict(), request.body, "newsletter confirmation");
    const result = await database.query<{ id: string } & QueryResultRow>(
      "UPDATE newsletter_subscribers SET status = 'active', subscribed_at = NOW(), " +
      "confirmation_token_hash = NULL, confirmation_expires_at = NULL " +
      "WHERE confirmation_token_hash = $1 AND status = 'pending' " +
      "AND confirmation_expires_at > NOW() RETURNING id",
      [confirmationHash(config, input.token)],
    );
    if (!result.rows[0]) throw new ApiError(400, "NEWSLETTER_CONFIRMATION_INVALID", "The confirmation link is invalid or expired.");
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { status: "active" } });
  });

  router.post("/unsubscribe", async (request, response) => {
    const input = parse(z.object({ token: tokenSchema }).strict(), request.body, "newsletter unsubscribe");
    const result = await database.query<{ id: string } & QueryResultRow>(
      "UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = NOW(), " +
      "confirmation_token_hash = NULL, confirmation_expires_at = NULL, unsubscribe_token_hash = NULL " +
      "WHERE unsubscribe_token_hash = $1 AND status IN ('pending', 'active') RETURNING id",
      [unsubscribeHash(config, input.token)],
    );
    if (!result.rows[0]) throw new ApiError(400, "NEWSLETTER_UNSUBSCRIBE_INVALID", "The unsubscribe link is invalid or has already been used.");
    response.status(204).end();
  });

  return router;
}

export function createAdminNewsletterRouter(database: Database, config: AppConfig): Router {
  const router = Router();

  router.get("/subscribers", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(listSchema, request.query, "newsletter subscriber query");
    const search = input.search ? "%" + input.search.toLowerCase() + "%" : null;
    const where = "($1::VARCHAR IS NULL OR status = $1::VARCHAR) AND ($2::TEXT IS NULL OR LOWER(email) LIKE $2)";
    const count = await database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total FROM newsletter_subscribers WHERE " + where,
      [input.status ?? null, search],
    );
    const rows = await database.query(
      "SELECT id, email, status, subscribed_at AS \"subscribedAt\", " +
      "unsubscribed_at AS \"unsubscribedAt\", created_at AS \"createdAt\" " +
      "FROM newsletter_subscribers WHERE " + where +
      " ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4",
      [input.status ?? null, search, input.limit, (input.page - 1) * input.limit],
    );
    const total = count.rows[0]?.total ?? 0;
    response.setHeader("Cache-Control", "no-store");
    response.json({
      data: {
        subscribers: rows.rows,
        pagination: { page: input.page, limit: input.limit, total, hasMore: input.page * input.limit < total },
      },
    });
  });

  router.post("/subscribers/:subscriberId/unsubscribe", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const id = uuid(request.params.subscriberId);
    const result = await transaction(database, async (client) => {
      const selected = await client.query<{ id: string; status: string } & QueryResultRow>(
        "SELECT id, status FROM newsletter_subscribers WHERE id = $1 FOR UPDATE",
        [id],
      );
      const subscriber = selected.rows[0];
      if (!subscriber) throw new ApiError(404, "NEWSLETTER_SUBSCRIBER_NOT_FOUND", "The subscriber was not found.");
      if (subscriber.status === "unsubscribed") return { changed: false, status: "unsubscribed" };

      await client.query(
        "UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = NOW(), " +
        "confirmation_token_hash = NULL, confirmation_expires_at = NULL, unsubscribe_token_hash = NULL WHERE id = $1",
        [id],
      );
      await client.query(
        "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id, changes) " +
        "VALUES ($1, 'newsletter_subscriber_unsubscribed', 'newsletter_subscriber', $2, $3::JSONB)",
        [actor.admin.id, id, JSON.stringify({ before: subscriber.status, after: "unsubscribed" })],
      );
      return { changed: true, status: "unsubscribed" };
    });
    response.json({ data: result });
  });

  return router;
}
