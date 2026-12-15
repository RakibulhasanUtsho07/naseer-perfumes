import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import {
  authenticateCustomer,
  loginCustomer,
  logoutCustomer,
  refreshCustomerSession,
  registerCustomer,
  requestOtp,
  verifyOtp,
  type OtpDelivery,
  type OtpPurpose,
} from "./auth.service.js";

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().min(8).max(24).optional(),
  password: z.string().min(12).max(128),
}).strict().refine((value) => Boolean(value.email || value.phone), {
  message: "Provide an email address or Bangladeshi mobile number.",
  path: ["email"],
});

const requestOtpSchema = z.object({
  destination: z.string().trim().min(5).max(254),
  purpose: z.enum(["verify_email", "verify_phone", "password_reset"]),
}).strict();

const verifyOtpSchema = z.object({
  destination: z.string().trim().min(5).max(254),
  purpose: z.enum(["verify_email", "verify_phone", "password_reset"]),
  code: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(12).max(128).optional(),
}).strict().superRefine((value, context) => {
  if (value.purpose === "password_reset" && !value.newPassword) {
    context.addIssue({ code: "custom", path: ["newPassword"], message: "A new password is required." });
  }
  if (value.purpose !== "password_reset" && value.newPassword !== undefined) {
    context.addIssue({ code: "custom", path: ["newPassword"], message: "Only password reset accepts a new password." });
  }
});

const loginSchema = z.object({
  identifier: z.string().trim().min(5).max(254),
  password: z.string().min(1).max(128),
}).strict();

function parseBody<T>(schema: z.ZodType<T>, body: unknown, label: string): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw badRequest(`The ${label} request is invalid.`, {
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}

function refreshCookie(token: string, config: AppConfig): string {
  const sameSite = config.NODE_ENV === "production" ? "None" : "Lax";
  const secure = config.NODE_ENV === "production" ? "; Secure" : "";
  const maxAge = 30 * 24 * 60 * 60;
  return `naseer_refresh=${token}; Path=/api/v1/auth/refresh; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure}`;
}

function clearRefreshCookie(config: AppConfig): string {
  const sameSite = config.NODE_ENV === "production" ? "None" : "Lax";
  const secure = config.NODE_ENV === "production" ? "; Secure" : "";
  return `naseer_refresh=; Path=/api/v1/auth/refresh; HttpOnly; SameSite=${sameSite}; Max-Age=0${secure}`;
}

function readRefreshCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === "naseer_refresh") {
      return part.slice(separator + 1).trim();
    }
  }
  return undefined;
}

export function createAuthRouter(
  database: Pick<Pool, "query" | "connect">,
  config: AppConfig,
  delivery?: OtpDelivery,
): Router {
  const router = Router();

  router.post("/register", async (request, response) => {
    const input = parseBody(registerSchema, request.body, "registration");
    const result = await registerCustomer(database, input);
    response.setHeader("Cache-Control", "no-store");
    response.status(201).json({ data: result });
  });

  router.post("/otp/request", async (request, response) => {
    const input = parseBody(requestOtpSchema, request.body, "OTP request");
    const result = await requestOtp(database, config, delivery, input.destination, input.purpose as OtpPurpose);
    response.setHeader("Cache-Control", "no-store");
    response.status(202).json({ data: result });
  });

  router.post("/otp/verify", async (request, response) => {
    const input = parseBody(verifyOtpSchema, request.body, "OTP verification");
    const result = await verifyOtp(database, config, input);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  router.post("/login", async (request, response) => {
    const input = parseBody(loginSchema, request.body, "sign-in");
    const result = await loginCustomer(database, config, input, {
      ipAddress: request.ip,
      userAgent: request.header("user-agent"),
    });
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Set-Cookie", refreshCookie(result.refreshToken, config));
    const { refreshToken: _refreshToken, refreshExpiresIn: _refreshExpiresIn, ...publicResult } = result;
    response.json({ data: publicResult });
  });

  router.post("/refresh", async (request, response) => {
    if (request.header("x-refresh-request") !== "1") {
      throw new ApiError(403, "REFRESH_HEADER_REQUIRED", "The refresh request header is required.");
    }
    const result = await refreshCustomerSession(
      database,
      config,
      readRefreshCookie(request.headers.cookie),
      { ipAddress: request.ip, userAgent: request.header("user-agent") },
    );
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Set-Cookie", refreshCookie(result.refreshToken, config));
    const { refreshToken: _refreshToken, refreshExpiresIn: _refreshExpiresIn, ...publicResult } = result;
    response.json({ data: publicResult });
  });

  router.get("/me", async (request, response) => {
    const result = await authenticateCustomer(database, config, request.header("authorization"));
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { customer: {
      id: result.customer.id,
      fullName: result.customer.full_name,
      email: result.customer.email,
      phone: result.customer.phone_e164,
      emailVerified: result.customer.email_verified_at !== null,
      phoneVerified: result.customer.phone_verified_at !== null,
    } } });
  });

  router.post("/logout", async (request, response) => {
    const result = await authenticateCustomer(database, config, request.header("authorization"));
    await logoutCustomer(database, result.identity);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Set-Cookie", clearRefreshCookie(config));
    response.status(204).end();
  });

  return router;
}
