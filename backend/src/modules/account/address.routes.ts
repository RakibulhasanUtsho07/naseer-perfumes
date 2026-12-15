import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { badRequest } from "../../http/errors.js";
import { authenticateCustomer, normalizeContact } from "../auth/auth.service.js";
import {
  createCustomerAddress,
  deleteCustomerAddress,
  listCustomerAddresses,
  updateCustomerAddress,
} from "./address.service.js";

const optionalText = (maximum: number) => z.string().trim().max(maximum).nullable().optional();

const createAddressSchema = z.object({
  label: optionalText(60),
  recipientName: z.string().trim().min(2).max(180),
  phone: z.string().trim().min(5).max(24),
  addressLine1: z.string().trim().min(3).max(300),
  addressLine2: optionalText(300),
  area: optionalText(120),
  city: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(120),
  postalCode: optionalText(20),
  countryCode: z.literal("BD").optional(),
  isDefault: z.boolean().default(false),
}).strict();

const updateAddressSchema = z.object({
  label: optionalText(60),
  recipientName: z.string().trim().min(2).max(180).optional(),
  phone: z.string().trim().min(5).max(24).optional(),
  addressLine1: z.string().trim().min(3).max(300).optional(),
  addressLine2: optionalText(300),
  area: optionalText(120),
  city: z.string().trim().min(2).max(120).optional(),
  district: z.string().trim().min(2).max(120).optional(),
  postalCode: optionalText(20),
  isDefault: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one address field to update.",
});

type CreateAddressBody = z.infer<typeof createAddressSchema>;
type UpdateAddressBody = z.infer<typeof updateAddressSchema>;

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

function normalizeAddressPhone(value: string): string {
  const contact = normalizeContact(value);
  if (contact.channel !== "phone") {
    throw badRequest("Address phone must be a valid Bangladeshi mobile number.");
  }
  return contact.destination;
}

export function createCustomerAddressRouter(
  database: Pick<Pool, "query" | "connect">,
  config: AppConfig,
): Router {
  const router = Router();

  router.get("/addresses", async (request, response) => {
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    const addresses = await listCustomerAddresses(database, auth.identity.customerId);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { addresses } });
  });

  router.post("/addresses", async (request, response) => {
    const parsed = parseBody(createAddressSchema, request.body, "address creation");
    const input: CreateAddressBody = { ...parsed, phone: normalizeAddressPhone(parsed.phone) };
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    const address = await createCustomerAddress(database, auth.identity.customerId, input);
    response.setHeader("Cache-Control", "no-store");
    response.status(201).json({ data: { address } });
  });

  router.patch("/addresses/:addressId", async (request, response) => {
    const parsedId = z.string().uuid().safeParse(request.params.addressId);
    if (!parsedId.success) throw badRequest("The address ID is invalid.");
    const parsed = parseBody(updateAddressSchema, request.body, "address update");
    const input: UpdateAddressBody = {
      ...parsed,
      ...(parsed.phone === undefined ? {} : { phone: normalizeAddressPhone(parsed.phone) }),
    };
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    const address = await updateCustomerAddress(database, auth.identity.customerId, parsedId.data, input);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { address } });
  });

  router.delete("/addresses/:addressId", async (request, response) => {
    const parsedId = z.string().uuid().safeParse(request.params.addressId);
    if (!parsedId.success) throw badRequest("The address ID is invalid.");
    const auth = await authenticateCustomer(database, config, request.header("authorization"));
    await deleteCustomerAddress(database, auth.identity.customerId, parsedId.data);
    response.setHeader("Cache-Control", "no-store");
    response.status(204).end();
  });

  return router;
}
