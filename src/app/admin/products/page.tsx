"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Plus, Package, Search, RefreshCw, Archive, Eye, EyeOff } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminNotice, AdminLoading, AdminPagination, AdminPageIntro, AdminStatus, AdminTableEmpty, formatMoney, formatDate } from "@/components/admin/AdminDataUI";

type Product = { id:string; category_id:string|null; slug:string; name_en:string; name_bn:string|null; status:string; updated_at:string; active_variants:number; minimum_price_paisa:string|null; primary_image_url:string|null };
type Category = { id:string; slug:string; name_en:string; name_bn:string|null; is_active:boolean };
type PageData = { products:Product[]; pagination:{page:number;pages:number;total:number} };

export default function AdminProductsPage() {
 const { request }=useAdminAuth();
 const [products,setProducts]=useState<Product[]>([]),[categories,setCategories]=useState<Category[]>([]);
 const [page,setPage]=useState(1),[pages,setPages]=useState(1),[total,setTotal]=useState(0);
 const [search,setSearch]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(true),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [categoryForm,setCategoryForm]=useState(false),[categoryName,setCategoryName]=useState(""),[categoryBn,setCategoryBn]=useState(""),[categorySlug,setCategorySlug]=useState("");
 const load=useCallback(async()=>{
  setBusy(true);setError("");
  try{
   const params=new URLSearchParams({page:String(page),limit:"20"});if(search.trim())params.set("search",search.trim());if(status)params.set("status",status);
   const [productData,categoryData]=await Promise.all([
    request<PageData>("/admin/catalog/products?"+params.toString()),
    request<{categories:Category[]}>("/admin/catalog/categories"),
   ]);
   setProducts(productData.products);setPages(productData.pagination.pages||1);setTotal(productData.pagination.total);setCategories(categoryData.categories);
  }catch(e){setError(e instanceof Error?e.message:"Could not load products.");}
  finally{setBusy(false);}
 },[request,page,search,status]);
 useEffect(()=>{void Promise.resolve().then(() => load());},[load]);
 async function createCategory(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setMessage("");setError("");
  try{
   await request("/admin/catalog/categories",{method:"POST",body:{slug:categorySlug,nameEn:categoryName,nameBn:categoryBn||null}});
   setCategoryName("");setCategoryBn("");setCategorySlug("");setCategoryForm(false);setMessage("Category created.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Category could not be created.");}
 }
 async function updateStatus(product:Product,next:"draft"|"published"|"archived"){
  setMessage("");setError("");
  try{
   if(next==="archived") await request("/admin/catalog/products/"+product.id,{method:"DELETE"});
   else await request("/admin/catalog/products/"+product.id,{method:"PATCH",body:{status:next}});
   setMessage("Product "+(next==="archived"?"archived":next)+".");await load();
  }catch(e){setError(e instanceof Error?e.message:"Product update failed.");}
 }
 return <div className="admin-page">
  <AdminPageIntro eyebrow="CATALOGUE MANAGEMENT" title="Products" description="Create products, manage bilingual catalogue information and control publication." action={<Link href="/admin/products/new" className="admin-primary-button"><Plus size={16}/> Add Product</Link>}/>
  {error&&<AdminNotice tone="error">{error}</AdminNotice>}{message&&<AdminNotice tone="success">{message}</AdminNotice>}
  <section className="admin-panel">
   <div className="admin-panel-heading"><div><h3>Product Catalogue</h3><p>{total} product record{total===1?"":"s"}</p></div><div className="admin-toolbar-group"><button className="admin-action-button" type="button" onClick={()=>setCategoryForm(v=>!v)}>+ Category</button><button className="admin-action-button" type="button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div></div>
   {categoryForm&&<form className="admin-inline-form" onSubmit={createCategory}>
    <label className="admin-field-label">Category name (English)<input value={categoryName} onChange={e=>{setCategoryName(e.target.value);setCategorySlug(e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""));}} required minLength={2}/></label>
    <label className="admin-field-label">Category name (Bangla)<input value={categoryBn} onChange={e=>setCategoryBn(e.target.value)}/></label>
    <label className="admin-field-label admin-field-full">Slug<input value={categorySlug} onChange={e=>setCategorySlug(e.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" required/></label>
    <div className="admin-data-form-actions"><button className="admin-secondary-button" type="button" onClick={()=>setCategoryForm(false)}>Cancel</button><button className="admin-primary-button" type="submit">Save category</button></div>
   </form>}
   <div className="admin-toolbar">
    <div className="admin-toolbar-group"><label className="admin-toolbar-search"><Search size={14}/><input className="admin-control" placeholder="Search products…" value={search} onChange={e=>{setPage(1);setSearch(e.target.value);}}/></label>
    <select className="admin-control" value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
    <span className="admin-count-badge">{categories.length} categories</span>
   </div>
   {busy?<AdminLoading/>:products.length===0?<AdminTableEmpty><Package size={24}/><p>No products match these filters.</p></AdminTableEmpty>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PRODUCT</th><th>PRICE</th><th>VARIANTS</th><th>STATUS</th><th>UPDATED</th><th>ACTIONS</th></tr></thead><tbody>
    {products.map(product=><tr key={product.id}><td><div className="admin-table-product">{product.primary_image_url?<img className="admin-product-thumb" src={product.primary_image_url} alt=""/>:<div className="admin-product-thumb"/>}<div><strong>{product.name_en}</strong><small>{product.slug}{product.name_bn?" · "+product.name_bn:""}</small></div></div></td><td>{product.minimum_price_paisa?formatMoney(product.minimum_price_paisa):"—"}</td><td>{product.active_variants}</td><td><AdminStatus value={product.status}/></td><td>{formatDate(product.updated_at)}</td><td><Link className="admin-action-button" href={"/admin/products/"+product.id}>Edit</Link>{product.status==="published"?<button className="admin-action-button" onClick={()=>void updateStatus(product,"draft")}><EyeOff size={13}/> Unpublish</button>:product.status==="draft"?<button className="admin-action-button" onClick={()=>void updateStatus(product,"published")}><Eye size={13}/> Publish</button>:null}{product.status!=="archived"&&<button className="admin-action-button admin-action-button--danger" onClick={()=>void updateStatus(product,"archived")}><Archive size={13}/> Archive</button>}</td></tr>)}
   </tbody></table></div>}
   <AdminPagination page={page} pages={pages} onChange={setPage}/>
  </section>
 </div>;
}
