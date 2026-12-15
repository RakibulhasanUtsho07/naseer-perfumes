"use client";

import {useCallback,useEffect,useState,type FormEvent} from "react";
import {Plus,Percent,RefreshCw,Power} from "lucide-react";
import {useAdminAuth} from "@/components/admin/AdminAuthProvider";
import {AdminNotice,AdminLoading,AdminPagination,AdminPageIntro,AdminStatus,AdminTableEmpty,formatDate,formatMoney} from "@/components/admin/AdminDataUI";

type Coupon={id:string;code:string;discountType:"percentage"|"fixed_paisa";discountValue:string;minimumOrderPaisa:string;maximumDiscountPaisa:string|null;startsAt:string;expiresAt:string;maximumUses:number|null;perCustomerLimit:number;totalUses:number;isActive:boolean;createdAt:string};
type Listing={coupons:Coupon[];pagination:{page:number;limit:number;total:number;hasMore:boolean}};
const localDateTime=(date:Date)=>{const adjusted=new Date(date.getTime()-date.getTimezoneOffset()*60000);return adjusted.toISOString().slice(0,16);};
export default function AdminCouponsPage(){
 const {request}=useAdminAuth();const [coupons,setCoupons]=useState<Coupon[]>([]),[page,setPage]=useState(1),[total,setTotal]=useState(0),[status,setStatus]=useState(""),[search,setSearch]=useState(""),[busy,setBusy]=useState(true),[error,setError]=useState(""),[message,setMessage]=useState(""),[showForm,setShowForm]=useState(false),[saving,setSaving]=useState(false);
 const [code,setCode]=useState(""),[type,setType]=useState<"percentage"|"fixed_paisa">("percentage"),[value,setValue]=useState("10"),[minimum,setMinimum]=useState("0"),[maxDiscount,setMaxDiscount]=useState(""),[starts,setStarts]=useState(""),[expires,setExpires]=useState(""),[maxUses,setMaxUses]=useState(""),[perCustomer,setPerCustomer]=useState("1");
 const load=useCallback(async()=>{setBusy(true);setError("");try{const q=new URLSearchParams({page:String(page),limit:"20"});if(status)q.set("isActive",status);if(search.trim())q.set("search",search.trim());const d=await request<Listing>("/admin/coupons?"+q.toString());setCoupons(d.coupons);setTotal(d.pagination.total);}catch(e){setError(e instanceof Error?e.message:"Coupons could not be loaded.");}finally{setBusy(false);}},[request,page,status,search]);
 useEffect(()=>{void Promise.resolve().then(() => load());},[load]);
 useEffect(()=>{void Promise.resolve().then(()=>{const now=Date.now();setStarts(localDateTime(new Date(now)));setExpires(localDateTime(new Date(now+7*86400000)));});},[]);
 async function create(e:FormEvent<HTMLFormElement>){e.preventDefault();setSaving(true);setError("");setMessage("");try{await request("/admin/coupons",{method:"POST",body:{
  code,discountType:type,discountValue:type==="percentage"?Number(value):Math.round(Number(value)*100),
  minimumOrderPaisa:Math.round(Number(minimum)*100),maximumDiscountPaisa:maxDiscount?Math.round(Number(maxDiscount)*100):null,
  startsAt:new Date(starts).toISOString(),expiresAt:new Date(expires).toISOString(),
  maximumUses:maxUses?Number(maxUses):null,perCustomerLimit:Number(perCustomer),isActive:true,
 }});setMessage("Coupon campaign created.");setShowForm(false);setCode("");await load();}catch(e){setError(e instanceof Error?e.message:"Coupon creation failed.");}finally{setSaving(false);}}
 async function toggle(c:Coupon){setError("");setMessage("");try{await request("/admin/coupons/"+c.id,{method:"PATCH",body:{isActive:!c.isActive}});setMessage(c.code+" "+(!c.isActive?"activated":"deactivated")+".");await load();}catch(e){setError(e instanceof Error?e.message:"Coupon update failed.");}}
 return <div className="admin-page"><AdminPageIntro eyebrow="PROMOTION MANAGEMENT" title="Coupons" description="Create discount campaigns and control activation, validity windows and redemption limits." action={<button className="admin-primary-button" onClick={()=>setShowForm(v=>!v)}><Plus size={16}/> New Coupon</button>}/>
 {error&&<AdminNotice tone="error">{error}</AdminNotice>}{message&&<AdminNotice tone="success">{message}</AdminNotice>}
 {showForm&&<section className="admin-panel"><div className="admin-panel-heading"><div><h3>Create coupon campaign</h3><p>All monetary values entered in BDT are stored as integer paisa.</p></div><button className="admin-action-button" onClick={()=>setShowForm(false)}>Close</button></div>
 <form className="admin-data-form" onSubmit={create} style={{paddingTop:18}}>
  <label className="admin-field-label">Coupon code<input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} required minLength={2} maxLength={60}/></label>
  <label className="admin-field-label">Discount type<select value={type} onChange={e=>setType(e.target.value as typeof type)}><option value="percentage">Percentage (%)</option><option value="fixed_paisa">Fixed amount (BDT)</option></select></label>
  <label className="admin-field-label">{type==="percentage"?"Discount percent":"Discount amount (BDT)"}<input type="number" min="1" max={type==="percentage"?100:undefined} step={type==="percentage"?"1":"0.01"} value={value} onChange={e=>setValue(e.target.value)} required/></label>
  <label className="admin-field-label">Minimum order (BDT)<input type="number" min="0" step="0.01" value={minimum} onChange={e=>setMinimum(e.target.value)} required/></label>
  <label className="admin-field-label">Maximum discount (BDT)<input type="number" min="0.01" step="0.01" value={maxDiscount} onChange={e=>setMaxDiscount(e.target.value)} placeholder="No cap"/></label>
  <label className="admin-field-label">Per-customer limit<input type="number" min="1" step="1" value={perCustomer} onChange={e=>setPerCustomer(e.target.value)} required/></label>
  <label className="admin-field-label">Starts at<input type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)} required/></label>
  <label className="admin-field-label">Expires at<input type="datetime-local" value={expires} onChange={e=>setExpires(e.target.value)} required/></label>
  <label className="admin-field-label">Maximum total uses<input type="number" min="1" step="1" value={maxUses} onChange={e=>setMaxUses(e.target.value)} placeholder="Unlimited"/></label>
  <div className="admin-data-form-actions"><button type="button" className="admin-secondary-button" onClick={()=>setShowForm(false)}>Cancel</button><button className="admin-primary-button" disabled={saving||!starts||!expires}>{saving?"Creating…":"Create campaign"}</button></div>
 </form></section>}
 <section className="admin-panel"><div className="admin-panel-heading"><div><h3>Coupon campaigns</h3><p>{total} campaign record{total===1?"":"s"}</p></div><button className="admin-action-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 <div className="admin-toolbar"><div className="admin-toolbar-group"><input className="admin-control" placeholder="Search coupon code…" value={search} onChange={e=>{setPage(1);setSearch(e.target.value);}}/><select className="admin-control" value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}}><option value="">All campaigns</option><option value="true">Active</option><option value="false">Inactive</option></select></div></div>
 {busy?<AdminLoading/>:coupons.length===0?<AdminTableEmpty><Percent size={24}/><p>No coupon campaigns found.</p></AdminTableEmpty>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>CODE</th><th>DISCOUNT</th><th>MINIMUM ORDER</th><th>USES</th><th>VALIDITY</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{coupons.map(c=><tr key={c.id}><td><strong>{c.code}</strong><small>Limit/customer: {c.perCustomerLimit}</small></td><td>{c.discountType==="percentage"?c.discountValue+"%":formatMoney(c.discountValue)}{c.maximumDiscountPaisa&&<small>Cap {formatMoney(c.maximumDiscountPaisa)}</small>}</td><td>{formatMoney(c.minimumOrderPaisa)}</td><td>{c.totalUses}{c.maximumUses===null?" / ∞":" / "+c.maximumUses}</td><td><small>From {formatDate(c.startsAt)}</small><small>Until {formatDate(c.expiresAt)}</small></td><td><AdminStatus value={c.isActive?"active":"inactive"}/></td><td><button className="admin-action-button" onClick={()=>void toggle(c)}><Power size={13}/> {c.isActive?"Deactivate":"Activate"}</button></td></tr>)}</tbody></table></div>}
 <AdminPagination page={page} pages={Math.max(1,Math.ceil(total/20))} onChange={setPage}/></section></div>;
}
