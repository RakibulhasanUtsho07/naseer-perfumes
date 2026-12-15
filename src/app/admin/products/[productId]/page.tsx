"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ImagePlus, PackageCheck, Save, Plus, Archive } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminLoading, AdminNotice, AdminPageIntro, AdminStatus, formatMoney } from "@/components/admin/AdminDataUI";

type Product = {
  id: string; category_id: string | null; slug: string; name_en: string; name_bn: string | null;
  short_description_en: string | null; short_description_bn: string | null;
  description_en: string | null; description_bn: string | null;
  fragrance_family: string | null; concentration: string | null; gender: string | null;
  manufacturer: string | null; model_3d_url: string | null; tags: string[]; status: string;
};
type Variant = {
  id: string; sku: string; size_ml: string | null; price_paisa: string;
  compare_at_price_paisa: string | null; stock_on_hand: number; stock_reserved: number;
  is_default: boolean; is_active: boolean; position: number;
};
type Media = { id: string; asset_kind: string; url: string; alt_text_en: string | null; alt_text_bn: string | null; mime_type: string | null; is_primary: boolean; is_active: boolean; position: number };
type Category = { id: string; name_en: string; is_active: boolean };
type FormState = {
  categoryId: string; slug: string; nameEn: string; nameBn: string; shortEn: string; shortBn: string;
  descriptionEn: string; descriptionBn: string; family: string; concentration: string; gender: string;
  manufacturer: string; model3dUrl: string; tags: string;
};
type VariantDraft = { price: string; compareAtPrice: string; isDefault: boolean; isActive: boolean; position: string };
const EMPTY_FORM: FormState = {
  categoryId: "", slug: "", nameEn: "", nameBn: "", shortEn: "", shortBn: "", descriptionEn: "", descriptionBn: "",
  family: "", concentration: "", gender: "", manufacturer: "", model3dUrl: "", tags: "",
};

function toPaisa(value: string, label: string): number {
  const normalized = value.trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(normalized)) throw new Error(label + " must be a valid BDT amount with up to two decimal places.");
  const parts = normalized.split(".");
  const amount = Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error(label + " must be greater than zero.");
  return amount;
}
function fromPaisa(value: string | null) {
  return value === null ? "" : (Number(value) / 100).toFixed(2);
}

export default function AdminProductDetailPage() {
  const params = useParams<{ productId: string }>();
  const productId = params.productId;
  const router = useRouter();
  const { request } = useAdminAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [media, setMedia] = useState<Media[]>([]);
  const [draft, setDraft] = useState<FormState>(EMPTY_FORM);
  const [variantDrafts, setVariantDrafts] = useState<Record<string, VariantDraft>>({});
  const [newSku, setNewSku] = useState("");
  const [newSize, setNewSize] = useState("50");
  const [newPrice, setNewPrice] = useState("");
  const [newComparePrice, setNewComparePrice] = useState("");
  const [newDefault, setNewDefault] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadAltEn, setUploadAltEn] = useState("");
  const [uploadAltBn, setUploadAltBn] = useState("");
  const [imageAltEn, setImageAltEn] = useState("");
  const [imageAltBn, setImageAltBn] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [detail, categoryData] = await Promise.all([
        request<{ product: Product; variants: Variant[]; media: Media[] }>("/admin/catalog/products/" + productId),
        request<{ categories: Category[] }>("/admin/catalog/categories"),
      ]);
      const p = detail.product;
      setProduct(p);
      setVariants(detail.variants);
      setMedia(detail.media);
      setCategories(categoryData.categories);
      setDraft({
        categoryId: p.category_id || "", slug: p.slug, nameEn: p.name_en, nameBn: p.name_bn || "",
        shortEn: p.short_description_en || "", shortBn: p.short_description_bn || "",
        descriptionEn: p.description_en || "", descriptionBn: p.description_bn || "",
        family: p.fragrance_family || "", concentration: p.concentration || "", gender: p.gender || "",
        manufacturer: p.manufacturer || "", model3dUrl: p.model_3d_url || "", tags: (p.tags || []).join(", "),
      });
      const next: Record<string, VariantDraft> = {};
      detail.variants.forEach((variant) => {
        next[variant.id] = {
          price: fromPaisa(variant.price_paisa), compareAtPrice: fromPaisa(variant.compare_at_price_paisa),
          isDefault: variant.is_default, isActive: variant.is_active, position: String(variant.position),
        };
      });
      setVariantDrafts(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load this product.");
    } finally {
      setLoading(false);
    }
  }, [request, productId]);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  function updateDraft<K extends keyof FormState>(key: K, value: FormState[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function updateVariant(id: string, key: keyof VariantDraft, value: string | boolean) {
    setVariantDrafts((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await request("/admin/catalog/products/" + productId, {
        method: "PATCH",
        body: {
          categoryId: draft.categoryId || null,
          slug: draft.slug.trim(), nameEn: draft.nameEn.trim(), nameBn: draft.nameBn.trim() || null,
          shortDescriptionEn: draft.shortEn.trim() || null, shortDescriptionBn: draft.shortBn.trim() || null,
          descriptionEn: draft.descriptionEn.trim() || null, descriptionBn: draft.descriptionBn.trim() || null,
          fragranceFamily: draft.family.trim() || null, concentration: draft.concentration.trim() || null,
          gender: draft.gender.trim() || null, manufacturer: draft.manufacturer.trim() || null,
          model3dUrl: draft.model3dUrl.trim() || null,
          tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 30),
        },
      });
      setMessage("Product information saved.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Product could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function saveVariant(variant: Variant) {
    const value = variantDrafts[variant.id];
    if (!value) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await request("/admin/catalog/products/" + productId + "/variants/" + variant.id, {
        method: "PATCH",
        body: {
          pricePaisa: toPaisa(value.price, "Selling price"),
          compareAtPricePaisa: value.compareAtPrice.trim() ? toPaisa(value.compareAtPrice, "Compare-at price") : null,
          isDefault: value.isDefault, isActive: value.isActive, position: Math.max(0, Number(value.position) || 0),
        },
      });
      setMessage("Variant " + variant.sku + " updated.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Variant could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function addVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await request("/admin/catalog/products/" + productId + "/variants", {
        method: "POST",
        body: {
          sku: newSku.trim(), sizeMl: newSize.trim() ? Number(newSize) : null,
          pricePaisa: toPaisa(newPrice, "Selling price"),
          compareAtPricePaisa: newComparePrice.trim() ? toPaisa(newComparePrice, "Compare-at price") : null,
          isDefault: newDefault,
        },
      });
      setNewSku(""); setNewPrice(""); setNewComparePrice(""); setNewDefault(false);
      setMessage("Variant created.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Variant could not be created.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadPrimaryImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!imageFile) {
      setError("Choose an image file before uploading.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await request<{ media: Media }>("/admin/catalog/products/" + productId + "/media/upload", {
        method: "PUT",
        body: imageFile,
        contentType: imageFile.type,
        headers: {
          "X-Image-Alt-En": uploadAltEn.trim(),
          "X-Image-Alt-Bn": encodeURIComponent(uploadAltBn.trim()),
        },
      });
      setMedia((current) => [
        ...current.map((item) => item.asset_kind === "image" ? { ...item, is_primary: false } : item),
        result.media,
      ]);
      setImageFile(null);
      setUploadAltEn("");
      setUploadAltBn("");
      setMessage("Image uploaded and registered as the primary product image.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed.");
    } finally {
      setSaving(false);
    }
  }

  async function addPrimaryImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await request("/admin/catalog/products/" + productId + "/media", {
        method: "POST",
        body: { assetKind: "image", url: imageUrl.trim(), altTextEn: imageAltEn.trim(), altTextBn: imageAltBn.trim() || null, isPrimary: true },
      });
      setImageUrl(""); setImageAltEn(""); setImageAltBn("");
      setMessage("New primary image URL registered. The previous primary image is no longer primary.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image metadata could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: "draft" | "published" | "archived") {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (status === "archived") {
        await request("/admin/catalog/products/" + productId, { method: "DELETE" });
        router.push("/admin/products");
        return;
      }
      await request("/admin/catalog/products/" + productId, { method: "PATCH", body: { status } });
      setMessage("Product status changed to " + status + ".");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Product status could not be changed.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="admin-page">
    <AdminPageIntro eyebrow="CATALOGUE MANAGEMENT" title={product ? product.name_en : "Product details"} description="Edit bilingual catalogue content, variants, pricing, product media and publication state." action={<Link href="/admin/products" className="admin-secondary-button"><ArrowLeft size={15} /> Back to products</Link>} />
    {error && <AdminNotice tone="error">{error}</AdminNotice>}
    {message && <AdminNotice tone="success">{message}</AdminNotice>}
    {loading ? <AdminLoading label="Loading product workspace…" /> : !product ? <AdminNotice tone="error">This product could not be found.</AdminNotice> : <>
      <section className="admin-form-panel">
        <div className="admin-form-heading"><h3>Product information</h3><p>Updates are validated by the backend. A published product must continue to meet all publication rules.</p></div>
        <form className="admin-data-form" onSubmit={saveProduct}>
          <label className="admin-field-label">Product name (English)<input required minLength={2} maxLength={180} value={draft.nameEn} onChange={(e) => updateDraft("nameEn", e.target.value)} /></label>
          <label className="admin-field-label">Product name (Bangla)<input value={draft.nameBn} onChange={(e) => updateDraft("nameBn", e.target.value)} /></label>
          <label className="admin-field-label">Slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={140} value={draft.slug} onChange={(e) => updateDraft("slug", e.target.value)} /></label>
          <label className="admin-field-label">Category<select value={draft.categoryId} onChange={(e) => updateDraft("categoryId", e.target.value)}><option value="">No category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name_en}{category.is_active ? "" : " (inactive)"}</option>)}</select></label>
          <label className="admin-field-label">Fragrance family<input maxLength={80} value={draft.family} onChange={(e) => updateDraft("family", e.target.value)} /></label>
          <label className="admin-field-label">Concentration<input maxLength={40} value={draft.concentration} onChange={(e) => updateDraft("concentration", e.target.value)} /></label>
          <label className="admin-field-label">Gender / collection<input maxLength={40} value={draft.gender} onChange={(e) => updateDraft("gender", e.target.value)} /></label>
          <label className="admin-field-label">Manufacturer<input maxLength={180} value={draft.manufacturer} onChange={(e) => updateDraft("manufacturer", e.target.value)} /></label>
          <label className="admin-field-label">Short description (English)<input maxLength={500} value={draft.shortEn} onChange={(e) => updateDraft("shortEn", e.target.value)} /></label>
          <label className="admin-field-label">Short description (Bangla)<input maxLength={500} value={draft.shortBn} onChange={(e) => updateDraft("shortBn", e.target.value)} /></label>
          <label className="admin-field-label admin-field-full">Full description (English)<textarea maxLength={20000} value={draft.descriptionEn} onChange={(e) => updateDraft("descriptionEn", e.target.value)} /></label>
          <label className="admin-field-label admin-field-full">Full description (Bangla)<textarea maxLength={20000} value={draft.descriptionBn} onChange={(e) => updateDraft("descriptionBn", e.target.value)} /></label>
          <label className="admin-field-label admin-field-full">Tags (comma separated)<input value={draft.tags} onChange={(e) => updateDraft("tags", e.target.value)} placeholder="woody, oud, evening" /></label>
          <label className="admin-field-label admin-field-full">3D model HTTPS URL<input type="url" value={draft.model3dUrl} onChange={(e) => updateDraft("model3dUrl", e.target.value)} placeholder="https://…" /></label>
          <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={saving}><Save size={15} />{saving ? "Saving…" : "Save product details"}</button></div>
        </form>
      </section>

      <section className="admin-form-panel">
        <div className="admin-form-heading"><h3>Variants and pricing</h3><p>Stock values are read-only here. Use the Inventory workspace for audited stock adjustments.</p></div>
        {variants.map((variant) => {
          const value = variantDrafts[variant.id];
          return <div key={variant.id} className="admin-form-panel" style={{ marginBottom: 12 }}>
            <div className="admin-panel-heading"><div><strong>{variant.sku}</strong><p>{variant.size_ml ? variant.size_ml + " ml" : "Size not specified"} · On hand {variant.stock_on_hand} · Reserved {variant.stock_reserved}</p></div><AdminStatus value={variant.is_active ? "active" : "blocked"} /></div>
            {value && <div className="admin-data-form">
              <label className="admin-field-label">Selling price (BDT)<input type="number" min="0.01" step="0.01" value={value.price} onChange={(e) => updateVariant(variant.id, "price", e.target.value)} /></label>
              <label className="admin-field-label">Compare-at price (BDT)<input type="number" min="0.01" step="0.01" value={value.compareAtPrice} onChange={(e) => updateVariant(variant.id, "compareAtPrice", e.target.value)} /></label>
              <label className="admin-field-label">Display position<input type="number" min="0" step="1" value={value.position} onChange={(e) => updateVariant(variant.id, "position", e.target.value)} /></label>
              <label className="admin-checkbox-row"><input type="checkbox" checked={value.isDefault} onChange={(e) => updateVariant(variant.id, "isDefault", e.target.checked)} /> Default variant</label>
              <label className="admin-checkbox-row"><input type="checkbox" checked={value.isActive} onChange={(e) => updateVariant(variant.id, "isActive", e.target.checked)} /> Active variant</label>
              <div className="admin-data-form-actions"><button className="admin-secondary-button" type="button" disabled={saving} onClick={() => void saveVariant(variant)}><Save size={14} /> Save {variant.sku}</button></div>
            </div>}
            <p className="admin-field-help">Current selling price: {formatMoney(variant.price_paisa)}{variant.compare_at_price_paisa ? " · Compare-at: " + formatMoney(variant.compare_at_price_paisa) : ""}</p>
          </div>;
        })}
        <div className="admin-form-heading"><h3>Add a variant</h3></div>
        <form className="admin-data-form" onSubmit={addVariant}>
          <label className="admin-field-label">SKU<input required minLength={2} maxLength={80} pattern="[A-Za-z0-9._-]+" value={newSku} onChange={(e) => setNewSku(e.target.value)} /></label>
          <label className="admin-field-label">Bottle size (ml)<input type="number" min="0.1" step="0.1" value={newSize} onChange={(e) => setNewSize(e.target.value)} /></label>
          <label className="admin-field-label">Selling price (BDT)<input type="number" min="0.01" step="0.01" required value={newPrice} onChange={(e) => setNewPrice(e.target.value)} /></label>
          <label className="admin-field-label">Compare-at price (BDT)<input type="number" min="0.01" step="0.01" value={newComparePrice} onChange={(e) => setNewComparePrice(e.target.value)} /></label>
          <label className="admin-checkbox-row"><input type="checkbox" checked={newDefault} onChange={(e) => setNewDefault(e.target.checked)} /> Make default variant</label>
          <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={saving}><Plus size={15} /> Add variant</button></div>
        </form>
      </section>

      <section className="admin-form-panel">
        <div className="admin-form-heading"><h3>Product media</h3><p>Upload a JPEG, PNG, WebP or AVIF image directly. The backend validates the file and sends it to the configured private S3-compatible storage service.</p></div>
        <div className="admin-detail-grid">
          {media.filter((item) => item.is_active).map((item) => <div key={item.id} className="admin-detail-item">
            {item.asset_kind === "image" ? <img src={item.url} alt={item.alt_text_en || ""} style={{ width: "100%", height: 150, objectFit: "contain", background: "#f8f6f0" }} /> : <PackageCheck size={24} />}
            <span>{item.asset_kind}{item.is_primary ? " · primary" : ""}</span><strong>{item.alt_text_en || item.url}</strong>
          </div>)}
        </div>
        <form className="admin-data-form" onSubmit={uploadPrimaryImage}>
          <label className="admin-field-label admin-field-full">Upload product image
            <input key={imageFile ? imageFile.name + imageFile.size : "empty-file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)} />
          </label>
          <label className="admin-field-label">Upload alt text (English)<input required minLength={4} maxLength={300} value={uploadAltEn} onChange={(e) => setUploadAltEn(e.target.value)} /></label>
          <label className="admin-field-label">Upload alt text (Bangla)<input maxLength={300} value={uploadAltBn} onChange={(e) => setUploadAltBn(e.target.value)} /></label>
          <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={saving || !imageFile}><ImagePlus size={15} />{saving ? "Uploading…" : "Upload and set primary image"}</button></div>
        </form>
        <div className="admin-form-heading"><h3>Or register an existing HTTPS image</h3><p>Use this for images already hosted on a trusted public CDN.</p></div>
        <form className="admin-data-form" onSubmit={addPrimaryImage}>
          <label className="admin-field-label admin-field-full">New primary image HTTPS URL<input type="url" required pattern="https://.*" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://cdn.example.com/perfume.webp" /></label>
          <label className="admin-field-label">Alt text (English)<input required minLength={4} maxLength={300} value={imageAltEn} onChange={(e) => setImageAltEn(e.target.value)} /></label>
          <label className="admin-field-label">Alt text (Bangla)<input maxLength={300} value={imageAltBn} onChange={(e) => setImageAltBn(e.target.value)} /></label>
          <div className="admin-data-form-actions"><button className="admin-primary-button" type="submit" disabled={saving}><ImagePlus size={15} /> Register primary image URL</button></div>
        </form>
      </section>

      <section className="admin-form-panel">
        <div className="admin-panel-heading"><div><h3>Publication and lifecycle</h3><p>Backend publication checks are authoritative.</p></div><AdminStatus value={product.status} /></div>
        <div className="admin-toolbar-group">
          {product.status === "published"
            ? <button className="admin-secondary-button" type="button" disabled={saving} onClick={() => void changeStatus("draft")}>Unpublish</button>
            : <button className="admin-primary-button" type="button" disabled={saving} onClick={() => void changeStatus("published")}>Publish product</button>}
          {product.status !== "archived" && <button className="admin-action-button admin-action-button--danger" type="button" disabled={saving} onClick={() => void changeStatus("archived")}><Archive size={14} /> Archive</button>}
        </div>
      </section>
    </>}
  </div>;
}
