"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, PackageCheck } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminNotice, AdminLoading, AdminPageIntro } from "@/components/admin/AdminDataUI";

type Category={id:string;name_en:string;is_active:boolean};
export default function NewProductPage(){
 const router=useRouter();
 const {request}=useAdminAuth();
 const [categories,setCategories]=useState<Category[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [nameEn,setNameEn]=useState(""),[nameBn,setNameBn]=useState(""),[slug,setSlug]=useState(""),[categoryId,setCategoryId]=useState("");
 const [shortEn,setShortEn]=useState(""),[shortBn,setShortBn]=useState(""),[descriptionEn,setDescriptionEn]=useState(""),[descriptionBn,setDescriptionBn]=useState("");
 const [family,setFamily]=useState(""),[concentration,setConcentration]=useState(""),[manufacturer,setManufacturer]=useState("");
 const [sku,setSku]=useState(""),[sizeMl,setSizeMl]=useState("50"),[price,setPrice]=useState(""),[stock,setStock]=useState("0");
 const [imageUrl,setImageUrl]=useState(""),[imageAltEn,setImageAltEn]=useState(""),[imageAltBn,setImageAltBn]=useState(""),[publish,setPublish]=useState(false);
 useEffect(()=>{void request<{categories:Category[]}>("/admin/catalog/categories").then(v=>setCategories(v.categories.filter(c=>c.is_active))).catch(e=>setError(e instanceof Error?e.message:"Unable to load categories.")).finally(()=>setLoading(false));},[request]);
 function updateName(value:string){setNameEn(value);setSlug(value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""));}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setMessage("");
  let productId="";
  try{
   const created=await request<{product:{id:string}}>("/admin/catalog/products",{method:"POST",body:{
    categoryId,slug,nameEn,nameBn,shortDescriptionEn:shortEn,shortDescriptionBn:shortBn,descriptionEn,descriptionBn,
    fragranceFamily:family||null,concentration:concentration||null,manufacturer:manufacturer||null,
   }});
   productId=created.product.id;
   const variant=await request<{variant:{id:string}}>("/admin/catalog/products/"+productId+"/variants",{method:"POST",body:{
    sku,sizeMl:sizeMl?Number(sizeMl):null,pricePaisa:Math.round(Number(price)*100),isDefault:true,
   }});
   if(imageUrl.trim()){
    await request("/admin/catalog/products/"+productId+"/media",{method:"POST",body:{
     assetKind:"image",url:imageUrl.trim(),altTextEn:imageAltEn.trim(),altTextBn:imageAltBn.trim()||null,isPrimary:true,position:0,
    }});
   }
   if(Number(stock)>0){
    await request("/admin/inventory/adjustments",{method:"POST",body:{
     variantId:variant.variant.id,quantityDelta:Number(stock),reason:"received",note:"Initial product stock received",
    }});
   }
   if(publish){
    await request("/admin/catalog/products/"+productId,{method:"PATCH",body:{status:"published"}});
   }
   setMessage("Product, variant"+(imageUrl?" and primary image":"")+(Number(stock)>0?" and initial stock":"")+(publish?" published":" saved as draft")+".");
   router.push("/admin/products");
  }catch(cause){
   const detail=cause instanceof Error?cause.message:"Product creation failed.";
   setError(productId?"Product record "+productId+" was created, but a later setup step failed: "+detail:detail);
  }finally{setBusy(false);}
 }
 return <div className="admin-page">
  <AdminPageIntro eyebrow="PRODUCT CATALOGUE" title="Add New Product" description="Create the product record, first variant, optional primary image and initial stock." action={<Link href="/admin/products" className="admin-secondary-button"><ArrowLeft size={15}/> Back to Products</Link>}/>
  {error&&<AdminNotice tone="error">{error}</AdminNotice>}{message&&<AdminNotice tone="success">{message}</AdminNotice>}
  {loading?<AdminLoading label="Loading categories…"/>:<form className="admin-product-form" onSubmit={submit}>
   <section className="admin-form-panel"><div className="admin-form-heading"><h3>Product information</h3><p>Bilingual names and English content are required by the current publication rules.</p></div>
    <div className="admin-data-form">
     <label className="admin-field-label">Product name (English)<input value={nameEn} onChange={e=>updateName(e.target.value)} required minLength={2}/></label>
     <label className="admin-field-label">Product name (Bangla)<input value={nameBn} onChange={e=>setNameBn(e.target.value)} required minLength={2}/></label>
     <label className="admin-field-label admin-field-full">Product slug<input value={slug} onChange={e=>setSlug(e.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" required/></label>
     <label className="admin-field-label">Category<select value={categoryId} onChange={e=>setCategoryId(e.target.value)} required><option value="">Select active category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_en}</option>)}</select></label>
     <label className="admin-field-label">Fragrance family<input value={family} onChange={e=>setFamily(e.target.value)} placeholder="Amber, Woody, Fresh…"/></label>
     <label className="admin-field-label">Concentration<input value={concentration} onChange={e=>setConcentration(e.target.value)} placeholder="EDP, EDT…"/></label>
     <label className="admin-field-label">Manufacturer<input value={manufacturer} onChange={e=>setManufacturer(e.target.value)}/></label>
     <label className="admin-field-label">Short description (English)<input value={shortEn} onChange={e=>setShortEn(e.target.value)} required/></label>
     <label className="admin-field-label">Short description (Bangla)<input value={shortBn} onChange={e=>setShortBn(e.target.value)}/></label>
     <label className="admin-field-label admin-field-full">Full description (English)<textarea value={descriptionEn} onChange={e=>setDescriptionEn(e.target.value)} required/></label>
     <label className="admin-field-label admin-field-full">Full description (Bangla)<textarea value={descriptionBn} onChange={e=>setDescriptionBn(e.target.value)}/></label>
    </div>
   </section>
   <section className="admin-form-panel"><div className="admin-form-heading"><h3>First variant & inventory</h3><p>Price is entered in BDT and converted to integer paisa before the API call. Stock is added through the audited inventory adjustment endpoint.</p></div>
    <div className="admin-data-form">
     <label className="admin-field-label">SKU<input value={sku} onChange={e=>setSku(e.target.value)} required pattern="[A-Za-z0-9._-]+" placeholder="NP-50ML-001"/></label>
     <label className="admin-field-label">Bottle size (ml)<input type="number" min="0.1" step="0.1" value={sizeMl} onChange={e=>setSizeMl(e.target.value)}/></label>
     <label className="admin-field-label">Price (BDT)<input type="number" min="0.01" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} required/></label>
     <label className="admin-field-label">Initial stock quantity<input type="number" min="0" step="1" value={stock} onChange={e=>setStock(e.target.value)} required/></label>
    </div>
   </section>
   <section className="admin-form-panel"><div className="admin-form-heading"><h3>Primary product image</h3><p>Use an externally hosted HTTPS image URL. This API registers media metadata; it does not upload the file.</p></div>
    <div className="admin-data-form">
     <label className="admin-field-label admin-field-full">Image HTTPS URL<input type="url" pattern="https://.*" value={imageUrl} onChange={e=>setImageUrl(e.target.value)} required={publish} placeholder="https://cdn.example.com/perfume.webp"/></label>
     <label className="admin-field-label">Image alt text (English)<input value={imageAltEn} onChange={e=>setImageAltEn(e.target.value)} required={publish}/></label>
     <label className="admin-field-label">Image alt text (Bangla)<input value={imageAltBn} onChange={e=>setImageAltBn(e.target.value)}/></label>
    </div>
   </section>
   <section className="admin-form-panel"><label className="admin-checkbox-row"><input type="checkbox" checked={publish} onChange={e=>setPublish(e.target.checked)}/> Publish after all setup steps pass</label><p className="admin-field-help">Publishing requires an active category, English and Bangla product names, English descriptions, an active variant and a primary image with English alt text.</p></section>
   <div className="admin-form-actions"><Link className="admin-secondary-button" href="/admin/products">Cancel</Link><button type="submit" disabled={busy||!categories.length} className="admin-primary-button">{busy?"Saving…":<><PackageCheck size={16}/> Save Product</>}</button></div>
  </form>}
 </div>;
}
