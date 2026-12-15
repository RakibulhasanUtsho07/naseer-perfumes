import { Router } from "express";
import type { Pool } from "pg";

import { badRequest } from "../http/errors.js";
import { catalogQuerySchema, productSlugSchema } from "./catalog.schemas.js";
import { getProductBySlug, listCategories, listProducts } from "./catalog.repository.js";

export function createCatalogRouter(database: Pick<Pool, "query">): Router {
  const router = Router();

  router.get("/categories", async (_request, response) => {
    response.json({ data: await listCategories(database) });
  });

  router.get("/products", async (request, response) => {
    const parsed = catalogQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw badRequest("The catalogue query is invalid.", {
        fields: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    const result = await listProducts(database, parsed.data);
    response.json({
      data: result.items,
      meta: {
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.totalItems,
        totalPages: result.totalPages,
      },
    });
  });

  router.get("/products/:slug", async (request, response) => {
    const parsed = productSlugSchema.safeParse(request.params.slug);
    if (!parsed.success) throw badRequest("The product slug is invalid.");
    response.json({ data: await getProductBySlug(database, parsed.data) });
  });

  return router;
}
