import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { createDatabasePool } from "../src/db/pool.js";
import { runMigrations } from "../src/db/migrate.js";
import { createLogger } from "../src/observability/logger.js";
import { bootstrapInitialOwner } from "../src/modules/admin/bootstrap.js";

test("Owner-only Manager invitations activate once and deactivation revokes every session", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().slice(0, 8);
  const ownerUsername = "qa-owner-" + suffix;
  const ownerEmail = "qa-owner-" + suffix + "@example.test";
  const managerUsername = "qa-manager-" + suffix;
  const managerEmail = "qa-manager-" + suffix + "@example.test";
  const ownerPassword = ["QA", "owner", "integration", suffix, "2026"].join("-");
  const managerPassword = ["QA", "manager", "integration", suffix, "2026"].join("-");
  const server = createServer(createApp({ config, database, logger }));
  const cleanup = { ownerId: undefined as string | undefined, managerId: undefined as string | undefined };

  context.after(async () => {
    const actorIds = [cleanup.ownerId, cleanup.managerId].filter((id): id is string => Boolean(id));
    if (actorIds.length > 0) {
      await database.query(
        "DELETE FROM admin_audit_logs WHERE admin_user_id = ANY($1::UUID[]) " +
        "OR resource_id IN (SELECT id FROM admin_invitations WHERE invited_by_admin_id = ANY($1::UUID[]))",
        [actorIds],
      );
    }
    if (cleanup.ownerId) {
      await database.query("DELETE FROM admin_invitations WHERE invited_by_admin_id = $1", [cleanup.ownerId]);
    }
    if (cleanup.managerId) await database.query("DELETE FROM admin_users WHERE id = $1", [managerId]);
    if (ownerId) await database.query("DELETE FROM admin_users WHERE id = $1", [cleanup.ownerId]);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);
  const owner = await bootstrapInitialOwner(database, {
    username: ownerUsername,
    email: ownerEmail,
    password: ownerPassword,
  });
  const ownerId = owner.id;
  cleanup.ownerId = ownerId;

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Admin team test server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const jsonHeaders = { "Content-Type": "application/json" };

  const ownerLogin = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: ownerEmail, password: ownerPassword }),
  });
  assert.equal(ownerLogin.status, 200);
  const ownerPayload = await ownerLogin.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(ownerPayload.data.admin.role, "owner");
  const ownerAuth = { Authorization: "Bearer " + ownerPayload.data.accessToken };

  const invite = await fetch(base + "/api/v1/admin/team/invitations", {
    method: "POST",
    headers: { ...jsonHeaders, ...ownerAuth },
    body: JSON.stringify({ username: managerUsername, email: managerEmail }),
  });
  assert.equal(invite.status, 201);
  const invitation = await invite.json() as {
    data: {
      invitation: { id: string; username: string; email: string; expiresAt: string };
      invitationToken: string;
      delivery: string;
    };
  };
  assert.equal(invitation.data.delivery, "manual");
  assert.equal(invitation.data.invitation.username, managerUsername);
  assert.match(invitation.data.invitationToken, /^[A-Za-z0-9_-]{64}$/);

  const accepted = await fetch(base + "/api/v1/admin/team/invitations/accept", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      invitationToken: invitation.data.invitationToken,
      password: managerPassword,
    }),
  });
  assert.equal(accepted.status, 201);
  const acceptedPayload = await accepted.json() as { data: { manager: { id: string; role: string } } };
  const managerId = acceptedPayload.data.manager.id;
  cleanup.managerId = managerId;
  assert.equal(acceptedPayload.data.manager.role, "manager");

  const replay = await fetch(base + "/api/v1/admin/team/invitations/accept", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      invitationToken: invitation.data.invitationToken,
      password: managerPassword,
    }),
  });
  assert.equal(replay.status, 400);

  const managerLogin = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: managerEmail, password: managerPassword }),
  });
  assert.equal(managerLogin.status, 200);
  const managerPayload = await managerLogin.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(managerPayload.data.admin.role, "manager");
  const managerAuth = { Authorization: "Bearer " + managerPayload.data.accessToken };

  const managerTeamList = await fetch(base + "/api/v1/admin/team", { headers: managerAuth });
  assert.equal(managerTeamList.status, 403);

  const managerInvite = await fetch(base + "/api/v1/admin/team/invitations", {
    method: "POST",
    headers: { ...jsonHeaders, ...managerAuth },
    body: JSON.stringify({ username: "blocked-manager-" + suffix, email: "blocked-" + suffix + "@example.test" }),
  });
  assert.equal(managerInvite.status, 403);

  const visibleTeam = await fetch(base + "/api/v1/admin/team", { headers: ownerAuth });
  assert.equal(visibleTeam.status, 200);
  const visiblePayload = await visibleTeam.json() as { data: { team: Array<{ id: string; isActive: boolean }> } };
  assert.equal(visiblePayload.data.team.find((entry) => entry.id === managerId)?.isActive, true);

  const revokeInvitation = await fetch(base + "/api/v1/admin/team/invitations", {
    method: "POST",
    headers: { ...jsonHeaders, ...ownerAuth },
    body: JSON.stringify({ username: "revoked-manager-" + suffix, email: "revoked-" + suffix + "@example.test" }),
  });
  assert.equal(revokeInvitation.status, 201);
  const revokedPayload = await revokeInvitation.json() as { data: { invitation: { id: string }; invitationToken: string } };
  const revokedInvitationId = revokedPayload.data.invitation.id;

  const revoked = await fetch(base + "/api/v1/admin/team/invitations/" + revokedInvitationId, {
    method: "DELETE",
    headers: ownerAuth,
  });
  assert.equal(revoked.status, 200);

  const revokedAcceptance = await fetch(base + "/api/v1/admin/team/invitations/accept", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      invitationToken: revokedPayload.data.invitationToken,
      password: managerPassword,
    }),
  });
  assert.equal(revokedAcceptance.status, 400);

  const deactivate = await fetch(base + "/api/v1/admin/team/managers/" + managerId, {
    method: "DELETE",
    headers: ownerAuth,
  });
  assert.equal(deactivate.status, 200);
  const deactivatedPayload = await deactivate.json() as { data: { manager: { isActive: boolean }; sessionsRevoked: number } };
  assert.equal(deactivatedPayload.data.manager.isActive, false);
  assert.equal(deactivatedPayload.data.sessionsRevoked, 1);

  const oldSession = await fetch(base + "/api/v1/admin/auth/me", { headers: managerAuth });
  assert.equal(oldSession.status, 401);

  const blockedLogin = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: managerEmail, password: managerPassword }),
  });
  assert.equal(blockedLogin.status, 401);

  const finalTeam = await fetch(base + "/api/v1/admin/team", { headers: ownerAuth });
  assert.equal(finalTeam.status, 200);
  const finalPayload = await finalTeam.json() as { data: { team: Array<{ id: string; isActive: boolean; role: string }> } };
  const managerRecord = finalPayload.data.team.find((entry) => entry.id === managerId);
  assert.equal(managerRecord?.isActive, false);
  assert.equal(managerRecord?.role, "manager");

  const managerAudit = await database.query<{ action: string } & import("pg").QueryResultRow>(
    "SELECT action FROM admin_audit_logs WHERE resource_id = $1 OR admin_user_id = $2 ORDER BY created_at",
    [managerId, managerId],
  );
  assert.ok(managerAudit.rows.some((row) => row.action === "manager_invitation_accepted"));
});
