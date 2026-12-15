import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";
import {
  changeAdminOrderStatus,
  getAdminOrder,
  listAdminOrders,
  markCodPaymentCollected,
} from "./orders.service.js";

const orderStatus = z.enum([
  "pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned",
]);

const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: orderStatus.optional(),
  search: z.string().trim().min(1).max(120).optional(),
}).strict();

const shipmentSchema = z.object({
  courierProvider: z.string().trim().min(2).max(80),
  courierConsignmentId: z.string().trim().min(2).max(180).optional(),
  trackingUrl: z.string().url().refine((value) => value.startsWith("https://"), {
    message: "Tracking URLs must use HTTPS.",
  }).optional(),
}).strict();

const statusChangeSchema = z.object({
  status: orderStatus,
  note: z.string().trim().min(2).max(500).optional(),
  shipment: shipmentSchema.optional(),
}).strict().superRefine((value, context) => {
  if ((value.status === "cancelled" || value.status === "returned") && !value.note) {
    context.addIssue({ code: "custom", path: ["note"], message: "A reason is required." });
  }
  if (value.status === "shipped" && !value.shipment) {
    context.addIssue({ code: "custom", path: ["shipment"], message: "Courier details are required." });
  }
  if (value.status !== "shipped" && value.shipment) {
    context.addIssue({ code: "custom", path: ["shipment"], message: "Courier details are only accepted when shipping an order." });
  }
});

const codPaymentSchema = z.object({
  note: z.string().trim().min(2).max(500),
}).strict();

function parseBody<T>(schema: z.ZodType<T>, body: unknown, label: string): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw badRequest("The " + label + " request is invalid.", {
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}

function parseOrderId(value: string | undefined): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw badRequest("The order ID is invalid.");
  return parsed.data;
}

export function createAdminOrdersRouter(
  database: Pick<Pool, "query" | "connect">,
  config: AppConfig,
): Router {
  const router = Router();

  router.get("/", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), ["owner", "manager"]);
    const filters = listSchema.safeParse(request.query);
    if (!filters.success) {
      throw badRequest("The order list filters are invalid.", {
        fields: filters.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    const result = await listAdminOrders(database, filters.data);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.get("/:orderId", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), ["owner", "manager"]);
    const orderId = parseOrderId(request.params.orderId);
    const order = await getAdminOrder(database, orderId);
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "The order was not found.");
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: order });
  });

  router.patch("/:orderId/status", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner", "manager"]);
    const orderId = parseOrderId(request.params.orderId);
    const input = parseBody(statusChangeSchema, request.body, "order status update");
    const result = await changeAdminOrderStatus(database, actor.admin.id, orderId, input);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.post("/:orderId/cod-payment", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner", "manager"]);
    const orderId = parseOrderId(request.params.orderId);
    const input = parseBody(codPaymentSchema, request.body, "COD payment collection");
    const result = await markCodPaymentCollected(database, actor.admin.id, orderId, input.note);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  return router;
}
