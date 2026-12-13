import { z } from "zod";

export const catalogQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  family: z.string().trim().min(1).max(60).optional(),
  minPricePaisa: z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  maxPricePaisa: z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  sort: z.enum(["popular", "newest", "price_asc", "price_desc"]).default("popular"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
}).superRefine((value, context) => {
  if (value.minPricePaisa !== undefined && value.maxPricePaisa !== undefined && value.minPricePaisa > value.maxPricePaisa) {
    context.addIssue({
      code: "custom",
      path: ["maxPricePaisa"],
      message: "must be greater than or equal to minPricePaisa",
    });
  }
});

export const productSlugSchema = z.string().trim().regex(
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  "must be a lowercase URL slug",
).max(120);
