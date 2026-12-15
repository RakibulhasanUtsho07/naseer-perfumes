import { Router } from "express";
import { z } from "zod";
import type { Pool } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";
import {
  acceptManagerInvitation,
  createManagerInvitation,
  deactivateManager,
  listAdminTeam,
  revokeManagerInvitation,
} from "./team.service.js";

const inviteSchema = z.object({
  username: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/),
  email: z.string().trim().email().max(254),
}).strict();

const acceptInvitationSchema = z.object({
  invitationToken: z.string().regex(/^[A-Za-z0-9_-]{64}$/),
  password: z.string().min(16).max(128),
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

function parseUuid(value: string | undefined, label: string): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw badRequest("The " + label + " is invalid.");
  return parsed.data;
}

export function createAdminTeamRouter(
  database: Pick<Pool, "query" | "connect">,
  config: AppConfig,
): Router {
  const router = Router();

  router.post("/invitations/accept", async (request, response) => {
    const input = parseBody(acceptInvitationSchema, request.body, "Manager invitation acceptance");
    const manager = await acceptManagerInvitation(
      database,
      config.OTP_HASH_SECRET,
      input,
      request.ip,
    );
    response.setHeader("Cache-Control", "no-store");
    response.status(201).json({ data: { manager } });
  });

  router.get("/", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner"]);
    const team = await listAdminTeam(database);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { team, actor: { id: actor.admin.id, role: actor.admin.role } } });
  });

  router.post("/invitations", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner"]);
    const input = parseBody(inviteSchema, request.body, "Manager invitation");
    const created = await createManagerInvitation(database, actor.admin.id, input);
    response.setHeader("Cache-Control", "no-store");
    response.status(201).json({
      data: {
        invitation: created.invitation,
        invitationToken: created.invitationToken,
        delivery: "manual",
        deliveryNote: "Share this one-time token with the invited Manager through an approved secure channel. It is shown only once.",
      },
    });
  });

  router.delete("/invitations/:invitationId", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner"]);
    const invitationId = parseUuid(request.params.invitationId, "invitation ID");
    const invitation = await revokeManagerInvitation(database, actor.admin.id, invitationId);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { invitation } });
  });

  router.delete("/managers/:managerId", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), ["owner"]);
    const managerId = parseUuid(request.params.managerId, "Manager ID");
    const result = await deactivateManager(database, actor.admin.id, managerId);
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: result });
  });

  return router;
}
