import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import {
  authenticateAdmin,
  loginAdmin,
  logoutAdmin,
  refreshAdminSession,
} from "./admin.service.js";

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
}).strict();

function parseLogin(body: unknown): { identifier: string; password: string } {
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest("The admin sign-in request is invalid.", {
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
  const maxAge = 12 * 60 * 60;
  return "naseer_admin_refresh=" + token +
    "; Path=/api/v1/admin/auth/refresh; HttpOnly; SameSite=" + sameSite +
    "; Max-Age=" + maxAge + secure;
}

function clearRefreshCookie(config: AppConfig): string {
  const sameSite = config.NODE_ENV === "production" ? "None" : "Lax";
  const secure = config.NODE_ENV === "production" ? "; Secure" : "";
  return "naseer_admin_refresh=; Path=/api/v1/admin/auth/refresh; HttpOnly; SameSite=" +
    sameSite + "; Max-Age=0" + secure;
}

function readRefreshCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === "naseer_admin_refresh") {
      return part.slice(separator + 1).trim();
    }
  }
  return undefined;
}

export function createAdminAuthRouter(
  database: Pick<Pool, "query" | "connect">,
  config: AppConfig,
): Router {
  const router = Router();

  router.post("/login", async (request, response) => {
    const input = parseLogin(request.body);
    const result = await loginAdmin(database, config, input, {
      ipAddress: request.ip,
      userAgent: request.header("user-agent"),
    });
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Set-Cookie", refreshCookie(result.refreshToken, config));
    const { refreshToken: _refreshToken, refreshExpiresIn: _refreshExpiresIn, ...publicResult } = result;
    response.json({ data: publicResult });
  });

  router.post("/refresh", async (request, response) => {
    if (request.header("x-admin-refresh-request") !== "1") {
      throw new ApiError(403, "ADMIN_REFRESH_HEADER_REQUIRED", "The admin refresh request header is required.");
    }
    const result = await refreshAdminSession(
      database,
      config,
      readRefreshCookie(request.headers.cookie),
    );
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Set-Cookie", refreshCookie(result.refreshToken, config));
    const { refreshToken: _refreshToken, refreshExpiresIn: _refreshExpiresIn, ...publicResult } = result;
    response.json({ data: publicResult });
  });

  router.get("/me", async (request, response) => {
    const result = await authenticateAdmin(database, config, request.header("authorization"));
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { admin: result.admin } });
  });

  router.post("/logout", async (request, response) => {
    const result = await authenticateAdmin(database, config, request.header("authorization"));
    await logoutAdmin(database, result.identity);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Set-Cookie", clearRefreshCookie(config));
    response.status(204).end();
  });

  return router;
}
