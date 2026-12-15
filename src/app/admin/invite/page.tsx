"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminNotice } from "@/components/admin/AdminDataUI";

export default function AcceptManagerInvitationPage() {
  const { request } = useAdminAuth();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The password confirmation does not match.");
      return;
    }
    setBusy(true);
    try {
      const result = await request<{ manager: { username: string; email: string; role: string } }>("/admin/team/invitations/accept", {
        method: "POST",
        body: { invitationToken: token.trim(), password },
      });
      setAccepted(result.manager.username);
      setToken("");
      setPassword("");
      setConfirmPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The invitation could not be accepted.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="admin-login-screen">
    <section className="admin-login-card">
      <span className="admin-login-mark"><ShieldCheck size={24} /></span>
      <span className="admin-eyebrow">NASEER PERFUMES · ADMIN ACCESS</span>
      {accepted ? <>
        <h1>Welcome, <em>{accepted}</em></h1>
        <p>Your Manager account is ready. Sign in with the username or email from your invitation.</p>
        <Link href="/admin/login" className="admin-primary-button">Continue to sign in</Link>
      </> : <>
        <h1>Accept <em>invitation</em></h1>
        <p>Use the one-time invitation token supplied by the store Owner. Your password must contain at least 16 characters.</p>
        {error && <AdminNotice tone="error">{error}</AdminNotice>}
        <form className="admin-login-form" onSubmit={submit}>
          <label htmlFor="invitation-token">Invitation token</label>
          <textarea id="invitation-token" required minLength={64} maxLength={64} rows={3} value={token} onChange={(e) => setToken(e.target.value)} />
          <label htmlFor="manager-password">Create password</label>
          <input id="manager-password" type="password" required minLength={16} maxLength={128} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <label htmlFor="manager-password-confirm">Confirm password</label>
          <input id="manager-password-confirm" type="password" required minLength={16} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          <button className="admin-primary-button" type="submit" disabled={busy}><KeyRound size={15} />{busy ? "Accepting…" : "Accept invitation"}</button>
        </form>
      </>}
      <div className="admin-login-security"><ShieldCheck size={14} /> One-time token · 48-hour expiry · Password hashing</div>
      <Link href="/admin/login" className="admin-login-store-link">Return to admin sign in</Link>
    </section>
  </main>;
}
