"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LockKeyhole, LogIn } from "lucide-react";
import { AdminNotice } from "@/components/admin/AdminDataUI";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";

export default function AdminLoginPage() {
  const router = useRouter();
  const { signIn, status, apiConfigured } = useAdminAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "authenticated") router.replace("/admin");
  }, [status, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await signIn(identifier.trim(), password); router.replace("/admin"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }

  return <main className="admin-login-screen">
    <section className="admin-login-card">
      <div className="admin-login-mark">N.</div>
      <span className="admin-eyebrow">NASEER PERFUMES · SECURE ACCESS</span>
      <h1>Welcome <em>back.</em></h1>
      <p>Sign in with your Owner or Manager account to manage the store.</p>
      {!apiConfigured && <AdminNotice tone="error">Admin API URL is not configured. Add NEXT_PUBLIC_API_BASE_URL to the frontend deployment environment.</AdminNotice>}
      {error && <AdminNotice tone="error">{error}</AdminNotice>}
      <form onSubmit={submit} className="admin-login-form">
        <label htmlFor="admin-identifier">Username or email</label>
        <input id="admin-identifier" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        <label htmlFor="admin-password">Password</label>
        <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="admin-primary-button" type="submit" disabled={busy || !apiConfigured}>
          {busy ? "Signing in…" : <><LogIn size={16} /> Sign in securely</>}
        </button>
      </form>
      <div className="admin-login-security"><LockKeyhole size={15} /> Refresh credentials remain in an HttpOnly cookie.</div>
      <Link className="admin-login-store-link" href="/">Return to storefront</Link>
    </section>
  </main>;
}
