import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import { badRequest } from "../../http/errors.js";
import {
  addGuestCartItem,
  clearGuestCart,
  createGuestCart,
  getGuestCart,
  isValidCartTokenShape,
  removeGuestCartItem,
  updateGuestCartItem,
} from "./cart.service.js";

const addSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
}).strict();

const updateSchema = z.object({
  quantity: z.number().int().min(1).max(99),
}).strict();

const itemIdSchema = z.string().uuid();

function cartToken(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  return isValidCartTokenShape(header) ? header : "";
}

export function createCartRouter(database: Pick<Pool, "query" | "connect">): Router {
  const router = Router();

  router.post("/", async (_request, response) => {
    const cart = await createGuestCart(database);
    response.setHeader("Cache-Control", "no-store");
    response.status(201).json({ data: cart });
  });

  router.get("/", async (request, response) => {
    const result = await getGuestCart(database, cartToken(request.header("x-cart-token")));
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.post("/items", async (request, response) => {
    const parsed = addSchema.safeParse(request.body);
    if (!parsed.success) {
      throw badRequest("The cart item is invalid.", {
        fields: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    const result = await addGuestCartItem(
      database,
      cartToken(request.header("x-cart-token")),
      parsed.data,
    );
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.patch("/items/:itemId", async (request, response) => {
    const id = itemIdSchema.safeParse(request.params.itemId);
    const body = updateSchema.safeParse(request.body);
    if (!id.success || !body.success) {
      const fields = [
        ...(id.success ? [] : id.error.issues.map((issue) => ({ field: "itemId", message: issue.message }))),
        ...(body.success ? [] : body.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }))),
      ];
      throw badRequest("The cart update is invalid.", { fields });
    }
    const result = await updateGuestCartItem(
      database,
      cartToken(request.header("x-cart-token")),
      id.data,
      body.data.quantity,
    );
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.delete("/items/:itemId", async (request, response) => {
    const id = itemIdSchema.safeParse(request.params.itemId);
    if (!id.success) throw badRequest("The cart item ID is invalid.");
    const result = await removeGuestCartItem(
      database,
      cartToken(request.header("x-cart-token")),
      id.data,
    );
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.delete("/", async (request, response) => {
    const result = await clearGuestCart(database, cartToken(request.header("x-cart-token")));
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  return router;
}
