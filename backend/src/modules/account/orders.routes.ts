import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { authenticateCustomer } from "../auth/auth.service.js";
import { getCustomerOrder, listCustomerOrders } from "./orders.service.js";

const orderNumberSchema = z.string().regex(/^NP-\d{8}-[A-F0-9]{12}$/);
const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
}).strict();

export function createCustomerOrderRouter(
  database: Pick<Pool, "query">,
  config: AppConfig,
): Router {
  const router = Router();

  router.get("/", async (request, response) => {
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    const pagination = paginationSchema.safeParse(request.query);
    if (!pagination.success) {
      throw badRequest("The order history pagination is invalid.", {
        fields: pagination.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    const result = await listCustomerOrders(
      database,
      auth.identity.customerId,
      pagination.data,
    );
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.get("/:orderNumber", async (request, response) => {
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    const orderNumber = orderNumberSchema.safeParse(request.params.orderNumber);
    if (!orderNumber.success) throw badRequest("The order number is invalid.");
    const result = await getCustomerOrder(database, auth.identity.customerId, orderNumber.data);
    if (!result) throw new ApiError(404, "ORDER_NOT_FOUND", "This order could not be found.");
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  return router;
}
