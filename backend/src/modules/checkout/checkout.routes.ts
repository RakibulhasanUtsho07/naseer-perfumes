import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { badRequest } from "../../http/errors.js";
import { authenticateCustomer } from "../auth/auth.service.js";
import {
  createGuestCheckoutOrder,
  getGuestOrder,
  type CheckoutInput,
} from "./checkout.service.js";

const checkoutSchema = z.object({
  customerName: z.string().trim().min(2).max(180),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().min(8).max(24),
  shippingAddress: z.object({
    recipientName: z.string().trim().min(2).max(180),
    addressLine1: z.string().trim().min(4).max(300),
    addressLine2: z.string().trim().max(300).optional(),
    area: z.string().trim().max(120).optional(),
    city: z.string().trim().min(2).max(120),
    district: z.string().trim().min(2).max(120),
    postalCode: z.string().trim().max(20).optional(),
    countryCode: z.literal("BD"),
  }).strict(),
  paymentMethod: z.enum(["cod", "bkash", "nagad", "rocket", "card"]),
  couponCode: z.string().trim().min(2).max(60).optional(),
  customerNote: z.string().trim().max(1000).optional(),
}).strict();

const orderNumberSchema = z.string().regex(/^NP-\d{8}-[A-F0-9]{12}$/);

function parseCheckout(body: unknown): CheckoutInput {
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest("The checkout request is invalid.", {
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}

export function createCheckoutRouter(
  database: Pick<Pool, "query" | "connect">,
  config: AppConfig,
): Router {
  const router = Router();

  router.post("/checkout", async (request, response) => {
    const input = parseCheckout(request.body);
    const authorization = request.header("authorization");
    const customerId = authorization
      ? (await authenticateCustomer(database, config, authorization)).identity.customerId
      : null;

    const result = await createGuestCheckoutOrder(
      database,
      config,
      request.header("x-cart-token"),
      request.header("idempotency-key"),
      customerId,
      input,
    );

    response.setHeader("Cache-Control", "no-store");
    response.status(result.replayed ? 200 : 201).json({
      data: {
        ...result.data,
        orderAccessToken: result.orderToken,
        replayed: result.replayed,
      },
    });
  });

  router.get("/:orderNumber", async (request, response) => {
    const orderNumber = orderNumberSchema.safeParse(request.params.orderNumber);
    if (!orderNumber.success) throw badRequest("The order number is invalid.");

    const result = await getGuestOrder(
      database,
      orderNumber.data,
      request.header("x-order-token"),
    );
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  return router;
}
