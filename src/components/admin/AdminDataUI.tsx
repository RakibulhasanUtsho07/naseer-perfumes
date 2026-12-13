// Shared components for live admin data screens.
"use client";

import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle } from "lucide-react";

export function AdminNotice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" | "success" }) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;
  return <div className={"admin-data-notice admin-data-notice--" + tone} role={tone === "error" ? "alert" : "status"}><Icon size={16} /><span>{children}</span></div>;
}
export function AdminLoading({ label = "Loading store data…" }: { label?: string }) {
  return <div className="admin-data-loading"><LoaderCircle size={19} className="admin-spin" />{label}</div>;
}
export function AdminTableEmpty({ children }: { children: ReactNode }) { return <div className="admin-table-empty">{children}</div>; }
export function AdminStatus({ value }: { value: string }) {
  const normalized = value.toLowerCase().replaceAll("_", "-");
  return <span className={"admin-status admin-status--" + normalized}>{value.replaceAll("_", " ")}</span>;
}
export function AdminPagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  return <div className="admin-pagination"><span>Page {page} of {pages}</span><div>
    <button type="button" className="admin-secondary-button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
    <button type="button" className="admin-secondary-button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
  </div></div>;
}
export function formatMoney(paisa: string | number | null | undefined) {
  const amount = Number(paisa ?? 0) / 100;
  return new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT", maximumFractionDigits: 2 }).format(amount);
}
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-BD", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
export function AdminPageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="admin-page-heading"><div><span className="admin-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}
