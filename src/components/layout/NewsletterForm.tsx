"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, CheckCircle2, AlertCircle } from "lucide-react";

type NewsletterStatus = "idle" | "loading" | "success" | "error";

export default function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<NewsletterStatus>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message || "Unable to validate this request.");
      setStatus("success");
      setMessage(payload.message || "Your email passed the preview check. Subscription is not active yet.");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <div className="newsletter-block">
      <p className="newsletter-block__intro">A NOTE FROM NASEER</p>
      <h3>Stay close to<br /><em>the world of scent.</em></h3>
      <form className="newsletter-form" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="newsletter-email">Email address</label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => { setEmail(event.target.value); setStatus("idle"); setMessage(""); }}
          placeholder="Your email address"
        />
        <button type="submit" disabled={status === "loading"} aria-label="Submit newsletter email">
          <ArrowUpRight size={17} />
        </button>
      </form>
      <p className="newsletter-block__consent">By subscribing, you agree to receive occasional brand updates. Preferences and privacy details will be provided before the live newsletter launches.</p>
      {message && (
        <p className={`newsletter-status newsletter-status--${status}`} role="status">
          {status === "success" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          {message}
        </p>
      )}
    </div>
  );
}
