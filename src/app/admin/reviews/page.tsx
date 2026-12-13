"use client";

import {useCallback,useEffect,useState} from "react";
import {RefreshCw,Star,Check, X} from "lucide-react";
import {useAdminAuth} from "@/components/admin/AdminAuthProvider";
import {AdminNotice,AdminLoading,AdminPagination,AdminPageIntro,AdminStatus,AdminTableEmpty,formatDate} from "@/components/admin/AdminDataUI";

type Review={id:string;productId:string;productSlug:string;productNameEn:string;customerId:string|null;customerName:string;rating:number;title:string|null;reviewText:string;status:string;moderationNote:string|null;createdAt:string};
type Listing={reviews:Review[];pagination:{page:number;limit:number;total:number;hasMore:boolean}};
export default function AdminReviewsPage(){
 const {request}=useAdminAuth();const [rows,setRows]=useState<Review[]>([]),[filter,setFilter]=useState("pending"),[page,setPage]=useState(1),[total,setTotal]=useState(0),[busy,setBusy]=useState(true),[saving,setSaving]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState(""),[notes,setNotes]=useState<Record<string,string>>({});
 const load=useCallback(async()=>{setBusy(true);setError("");try{const q=new URLSearchParams({page:String(page),limit:"20",status:filter});const d=await request<Listing>("/admin/reviews?"+q.toString());setRows(d.reviews);setTotal(d.pagination.total);}catch(e){setError(e instanceof Error?e.message:"Reviews could not be loaded.");}finally{setBusy(false);}},[request,page,filter]);
 useEffect(()=>{void Promise.resolve().then(() => load());},[load]);
 async function moderate(r:Review,next:"approved"|"rejected"){setSaving(r.id);setError("");setMessage("");try{await request("/admin/reviews/"+r.id+"/moderation",{method:"PATCH",body:{status:next,moderationNote:notes[r.id]?.trim()||null}});setMessage("Review "+next+".");await load();}catch(e){setError(e instanceof Error?e.message:"Review moderation failed.");}finally{setSaving("");}}
 return <div className="admin-page"><AdminPageIntro eyebrow="CUSTOMER FEEDBACK" title="Reviews" description="Moderate verified-purchase reviews. Only approved reviews are visible in the public product catalogue."/>
 {error&&<AdminNotice tone="error">{error}</AdminNotice>}{message&&<AdminNotice tone="success">{message}</AdminNotice>}
 <section className="admin-panel"><div className="admin-panel-heading"><div><h3>Review moderation queue</h3><p>{total} review{total===1?"":"s"} in this queue</p></div><button className="admin-action-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 <div className="admin-toolbar"><div className="admin-toolbar-group">{["pending","approved","rejected"].map(s=><button key={s} className={filter===s?"admin-primary-button":"admin-secondary-button"} onClick={()=>{setPage(1);setFilter(s);}}>{s[0].toUpperCase()+s.slice(1)}</button>)}</div></div>
 {busy?<AdminLoading/>:rows.length===0?<AdminTableEmpty><Star size={24}/><p>No {filter} reviews.</p></AdminTableEmpty>:<div>{rows.map(r=><article className="admin-review-card" key={r.id}><div><div className="admin-review-meta"><strong>{r.productNameEn}</strong><span>{r.customerName}</span><span>{formatDate(r.createdAt)}</span><AdminStatus value={r.status}/></div><h4>{r.title||"Customer review"} · {"★".repeat(r.rating)}{"☆".repeat(5-r.rating)}</h4><p>{r.reviewText}</p>{r.moderationNote&&<small>Previous note: {r.moderationNote}</small>}<div style={{maxWidth:500,marginTop:12}}><label className="admin-field-label">Moderation note (optional)<input maxLength={500} value={notes[r.id]??""} onChange={e=>setNotes(s=>({...s,[r.id]:e.target.value}))} placeholder="Reason or context for this decision"/></label></div></div><div className="admin-toolbar-group" style={{alignSelf:"start"}}>{r.status!=="approved"&&<button disabled={saving===r.id} className="admin-action-button" onClick={()=>void moderate(r,"approved")}><Check size={14}/> Approve</button>}{r.status!=="rejected"&&<button disabled={saving===r.id} className="admin-action-button admin-action-button--danger" onClick={()=>void moderate(r,"rejected")}><X size={14}/> Reject</button>}</div></article>)}</div>}
 <AdminPagination page={page} pages={Math.max(1,Math.ceil(total/20))} onChange={setPage}/></section></div>;
}
