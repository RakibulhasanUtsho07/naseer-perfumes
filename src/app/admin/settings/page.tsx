"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Save, Store, SlidersHorizontal } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminLoading, AdminNotice, AdminPageIntro } from "@/components/admin/AdminDataUI";

type StoreSettings = {
  storeNameEn: string;
  storeNameBn: string;
  supportEmail: string | null;
  supportPhone: string | null;
  whatsappNumber: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  tiktokUrl: string | null;
  addressEn: string | null;
  addressBn: string | null;
};
type CheckoutSettings = { shippingFeePaisa: number; taxRateBps: number; codEnabled: boolean };
const EMPTY_PROFILE: StoreSettings = {
  storeNameEn: "Naseer Perfumes",
  storeNameBn: "নাসির পারফিউমস",
  supportEmail: null, supportPhone: null, whatsappNumber: null,
  logoUrl: null, faviconUrl: null, facebookUrl: null, instagramUrl: null, tiktokUrl: null,
  addressEn: null, addressBn: null,
};

function toMinorUnits(value: string, label: string): number {
  const normalized = value.trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error(label + " must be a non-negative amount with up to two decimal places.");
  }
  const parts = normalized.split(".");
  const result = Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(result)) throw new Error(label + " is too large.");
  return result;
}

export default function AdminSettingsPage() {
  const { admin, request } = useAdminAuth();
  const [profile, setProfile] = useState<StoreSettings>(EMPTY_PROFILE);
  const [shippingFee, setShippingFee] = useState("0.00");
  const [taxPercent, setTaxPercent] = useState("0");
  const [codEnabled, setCodEnabled] = useState(false);
  const [profileConfigured, setProfileConfigured] = useState(false);
  const [checkoutConfigured, setCheckoutConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingCheckout, setSavingCheckout] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [storeData, checkoutData] = await Promise.all([
        request<{ configured: boolean; settings: StoreSettings | null }>("/admin/settings/store"),
        request<{ configured: boolean; settings: CheckoutSettings | null }>("/admin/settings/checkout"),
      ]);
      setProfile({ ...EMPTY_PROFILE, ...(storeData.settings || {}) });
      setProfileConfigured(storeData.configured);
      setCheckoutConfigured(checkoutData.configured);
      if (checkoutData.settings) {
        setShippingFee((checkoutData.settings.shippingFeePaisa / 100).toFixed(2));
        setTaxPercent((checkoutData.settings.taxRateBps / 100).toString());
        setCodEnabled(checkoutData.settings.codEnabled);
      } else {
        setShippingFee("0.00");
        setTaxPercent("0");
        setCodEnabled(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load store settings.");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  function updateProfile<K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setError("");
    setMessage("");
    try {
      const result = await request<{ configured: boolean; settings: StoreSettings }>("/admin/settings/store", {
        method: "PUT",
        body: {
          ...profile,
          supportEmail: profile.supportEmail?.trim() || null,
          supportPhone: profile.supportPhone?.trim() || null,
          whatsappNumber: profile.whatsappNumber?.trim() || null,
          logoUrl: profile.logoUrl?.trim() || null,
          faviconUrl: profile.faviconUrl?.trim() || null,
          facebookUrl: profile.facebookUrl?.trim() || null,
          instagramUrl: profile.instagramUrl?.trim() || null,
          tiktokUrl: profile.tiktokUrl?.trim() || null,
          addressEn: profile.addressEn?.trim() || null,
          addressBn: profile.addressBn?.trim() || null,
        },
      });
      setProfile({ ...EMPTY_PROFILE, ...result.settings });
      setProfileConfigured(result.configured);
      setMessage("Public store profile saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Store profile could not be saved.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingCheckout(true);
    setError("");
    setMessage("");
    try {
      const taxRateBps = toMinorUnits(taxPercent, "Tax rate");
      if (taxRateBps > 10000) throw new Error("Tax rate cannot exceed 100%.");
      const result = await request<{ configured: boolean; settings: CheckoutSettings }>("/admin/settings/checkout", {
        method: "PUT",
        body: {
          shippingFeePaisa: toMinorUnits(shippingFee, "Shipping fee"),
          taxRateBps,
          codEnabled,
        },
      });
      setCheckoutConfigured(result.configured);
      setMessage("Checkout configuration saved. COD is " + (result.settings.codEnabled ? "enabled" : "disabled") + ".");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout settings could not be saved.");
    } finally {
      setSavingCheckout(false);
    }
  }

  if (admin?.role !== "owner") {
    return <div className="admin-page"><AdminPageIntro eyebrow="OWNER CONTROL" title="Store Settings" description="These controls are restricted to the store Owner." /><AdminNotice tone="error">Only the Owner role can view or change store and checkout settings.</AdminNotice></div>;
  }

  return <div className="admin-page">
    <AdminPageIntro eyebrow="STORE CONFIGURATION" title="Store Settings" description="Manage public store identity and Owner-controlled checkout rules." />
    {error && <AdminNotice tone="error">{error}</AdminNotice>}
    {message && <AdminNotice tone="success">{message}</AdminNotice>}
    {loading ? <AdminLoading label="Loading Owner settings…" /> : <>
      <section className="admin-form-panel">
        <div className="admin-form-heading">
          <h3><Store size={18} /> Store profile <span className="admin-status">{profileConfigured ? "Configured" : "Not configured"}</span></h3>
          <p>These values are published by the read-only storefront settings endpoint. Contact and social URLs must use HTTPS where applicable.</p>
        </div>
        <form className="admin-data-form" onSubmit={saveProfile}>
          <label className="admin-field-label">Store name (English)<input required minLength={2} maxLength={120} value={profile.storeNameEn} onChange={(e) => updateProfile("storeNameEn", e.target.value)} /></label>
          <label className="admin-field-label">Store name (Bangla)<input required minLength={2} maxLength={120} value={profile.storeNameBn} onChange={(e) => updateProfile("storeNameBn", e.target.value)} /></label>
          <label className="admin-field-label">Support email<input type="email" value={profile.supportEmail || ""} onChange={(e) => updateProfile("supportEmail", e.target.value || null)} /></label>
          <label className="admin-field-label">Support phone (+8801…)<input value={profile.supportPhone || ""} onChange={(e) => updateProfile("supportPhone", e.target.value || null)} placeholder="+8801XXXXXXXXX" /></label>
          <label className="admin-field-label">WhatsApp number (+8801…)<input value={profile.whatsappNumber || ""} onChange={(e) => updateProfile("whatsappNumber", e.target.value || null)} placeholder="+8801XXXXXXXXX" /></label>
          <label className="admin-field-label">Logo HTTPS URL<input type="url" value={profile.logoUrl || ""} onChange={(e) => updateProfile("logoUrl", e.target.value || null)} placeholder="https://…" /></label>
          <label className="admin-field-label">Favicon HTTPS URL<input type="url" value={profile.faviconUrl || ""} onChange={(e) => updateProfile("faviconUrl", e.target.value || null)} placeholder="https://…" /></label>
          <label className="admin-field-label">Facebook HTTPS URL<input type="url" value={profile.facebookUrl || ""} onChange={(e) => updateProfile("facebookUrl", e.target.value || null)} /></label>
          <label className="admin-field-label">Instagram HTTPS URL<input type="url" value={profile.instagramUrl || ""} onChange={(e) => updateProfile("instagramUrl", e.target.value || null)} /></label>
          <label className="admin-field-label">TikTok HTTPS URL<input type="url" value={profile.tiktokUrl || ""} onChange={(e) => updateProfile("tiktokUrl", e.target.value || null)} /></label>
          <label className="admin-field-label">Store address (English)<textarea maxLength={500} value={profile.addressEn || ""} onChange={(e) => updateProfile("addressEn", e.target.value || null)} /></label>
          <label className="admin-field-label">Store address (Bangla)<textarea maxLength={500} value={profile.addressBn || ""} onChange={(e) => updateProfile("addressBn", e.target.value || null)} /></label>
          <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={savingProfile}><Save size={15} />{savingProfile ? "Saving…" : "Save store profile"}</button></div>
        </form>
      </section>

      <section className="admin-form-panel">
        <div className="admin-form-heading">
          <h3><SlidersHorizontal size={18} /> Checkout configuration <span className="admin-status">{checkoutConfigured ? "Configured" : "Required before checkout"}</span></h3>
          <p>Money is converted to integer paisa and tax percent to basis points before the API call. The backend validates and audits every update.</p>
        </div>
        <form className="admin-data-form" onSubmit={saveCheckout}>
          <label className="admin-field-label">Shipping fee (BDT)<input type="number" min="0" max="90000000000000" step="0.01" required value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} /></label>
          <label className="admin-field-label">Tax rate (%)<input type="number" min="0" max="100" step="0.01" required value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} /></label>
          <label className="admin-checkbox-row"><input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} /> Enable cash on delivery</label>
          <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={savingCheckout}><Save size={15} />{savingCheckout ? "Saving…" : "Save checkout settings"}</button></div>
        </form>
        <div className="admin-preview-notice"><strong>Important</strong><p>Enabling COD makes the checkout configuration eligible to pass the backend settings gate. It does not connect an online payment gateway or courier provider.</p></div>
      </section>
    </>}
  </div>;
}
