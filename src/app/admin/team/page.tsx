"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Copy, RefreshCw, ShieldCheck, UserPlus, UserX } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminLoading, AdminNotice, AdminPageIntro, AdminStatus, formatDate } from "@/components/admin/AdminDataUI";

type TeamMember = {
  id: string; username: string; email: string; role: "owner" | "manager";
  isActive: boolean; lastLoginAt: string | null; createdAt: string;
};
type InvitationResult = { invitation: { id: string; username: string; email: string; expiresAt: string }; invitationToken: string; delivery: "manual"; deliveryNote: string };

export default function AdminTeamPage() {
  const { admin, request } = useAdminAuth();
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [invitation, setInvitation] = useState<InvitationResult | null>(null);
  const [pendingDeactivate, setPendingDeactivate] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request<{ team: TeamMember[] }>("/admin/team");
      setTeam(result.team);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the admin team.");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setInvitation(null);
    setCopied(false);
    try {
      const result = await request<InvitationResult>("/admin/team/invitations", {
        method: "POST",
        body: { username: username.trim(), email: email.trim() },
      });
      setInvitation(result);
      setUsername("");
      setEmail("");
      setMessage("Manager invitation created. Copy the one-time token now.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Manager invitation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function copyToken() {
    if (!invitation?.invitationToken) return;
    try {
      await navigator.clipboard.writeText(invitation.invitationToken);
      setCopied(true);
    } catch {
      setError("Clipboard access is unavailable. Select and copy the token manually.");
    }
  }

  async function deactivate(managerId: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await request<{ manager: { username: string }; sessionsRevoked: number }>(
        "/admin/team/managers/" + managerId,
        { method: "DELETE" },
      );
      setMessage(result.manager.username + " was deactivated; " + result.sessionsRevoked + " active session(s) revoked.");
      setPendingDeactivate("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Manager deactivation failed.");
    } finally {
      setBusy(false);
    }
  }

  if (admin?.role !== "owner") {
    return <div className="admin-page"><AdminPageIntro eyebrow="OWNER CONTROL" title="Admin Team" description="Manager provisioning is restricted to the Owner." /><AdminNotice tone="error">Only the Owner role can manage administrators.</AdminNotice></div>;
  }

  return <div className="admin-page">
    <AdminPageIntro eyebrow="ACCESS MANAGEMENT" title="Admin Team" description="Invite Managers, review active accounts and immediately revoke access when needed." action={<button className="admin-secondary-button" type="button" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button>} />
    {error && <AdminNotice tone="error">{error}</AdminNotice>}
    {message && <AdminNotice tone="success">{message}</AdminNotice>}
    <section className="admin-form-panel">
      <div className="admin-form-heading"><h3><UserPlus size={18} /> Invite a Manager</h3><p>The invitation expires after 48 hours and can be accepted once. Delivery is manual; no email provider is configured.</p></div>
      <form className="admin-data-form" onSubmit={invite}>
        <label className="admin-field-label">Username<input required minLength={3} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,79}" value={username} onChange={(e) => setUsername(e.target.value)} /></label>
        <label className="admin-field-label">Email address<input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={busy}><UserPlus size={15} />{busy ? "Creating…" : "Create invitation"}</button></div>
      </form>
      {invitation && <div className="admin-preview-notice">
        <strong>One-time invitation token — shown only in this response</strong>
        <p>{invitation.invitation.username} · {invitation.invitation.email} · Expires {formatDate(invitation.invitation.expiresAt)}</p>
        <textarea readOnly rows={3} value={invitation.invitationToken} aria-label="One-time Manager invitation token" />
        <div className="admin-form-actions"><button className="admin-secondary-button" type="button" onClick={() => void copyToken()}><Copy size={14} />{copied ? "Copied" : "Copy token"}</button></div>
        <p>{invitation.deliveryNote} The invited person must open <strong>/admin/invite</strong> and set a password of at least 16 characters.</p>
      </div>}
    </section>

    <section className="admin-panel">
      <div className="admin-panel-heading"><div><h3><ShieldCheck size={18} /> Admin accounts</h3><p>{team.length} account(s) · Owners and Managers</p></div></div>
      {loading ? <AdminLoading label="Loading admin accounts…" /> : <div className="admin-table-wrap">
        <table className="admin-table"><thead><tr><th>ACCOUNT</th><th>ROLE</th><th>STATUS</th><th>LAST SIGN IN</th><th>CREATED</th><th>ACTION</th></tr></thead>
          <tbody>{team.map((member) => <tr key={member.id}>
            <td><strong>{member.username}</strong><small>{member.email}</small></td>
            <td>{member.role}</td><td><AdminStatus value={member.isActive ? "active" : "blocked"} /></td>
            <td>{formatDate(member.lastLoginAt)}</td><td>{formatDate(member.createdAt)}</td>
            <td>{member.role === "manager" && member.isActive ? pendingDeactivate === member.id
              ? <span className="admin-toolbar-group"><button className="admin-action-button admin-action-button--danger" disabled={busy} onClick={() => void deactivate(member.id)}>Confirm</button><button className="admin-action-button" onClick={() => setPendingDeactivate("")}>Cancel</button></span>
              : <button className="admin-action-button admin-action-button--danger" disabled={busy} onClick={() => setPendingDeactivate(member.id)}><UserX size={13} /> Deactivate</button>
              : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
    <AdminNotice>Deactivation disables the Manager account and revokes all active admin sessions immediately. The API does not expose a pending-invitation list, so this screen can revoke an invitation only after a future listing endpoint is added.</AdminNotice>
  </div>;
}
