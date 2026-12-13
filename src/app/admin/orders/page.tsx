"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, RefreshCw, ChevronDown, Truck, Banknote } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminNotice, AdminLoading, AdminPagination, AdminPageIntro, AdminStatus, AdminTableEmpty, formatMoney, formatDate } from "@/components/admin/AdminDataUI";

type Order={id:string;orderNumber:string;status:string;paymentStatus:string;paymentMethod:string;currency:string;customerName:string;customerEmail?:string|null;customerPhoneE164:string;subtotalPaisa:string;discountPaisa:string;shippingPaisa:string;taxPaisa:string;totalPaisa:string;createdAt:string;itemCount:number};
type OrderList={orders:Order[];pagination:{page:number;pages:number;total:number}};
const transitions:Record<string,string[]>={pending:["confirmed","cancelled"],confirmed:["processing","cancelled"],processing:["shipped","cancelled"],shipped:["delivered","returned"],delivered:["returned"],cancelled:[],returned:[]};

export default function AdminOrdersPage(){
 const {request}=useAdminAuth();
 const [orders,setOrders]=useState<Order[]>([]),[page,setPage]=useState(1),[pages,setPages]=useState(1),[total,setTotal]=useState(0),[search,setSearch]=useState(""),[filter,setFilter]=useState("");
 const [busy,setBusy]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [active,setActive]=useState<Order|null>(null),[nextStatus,setNextStatus]=useState(""),[note,setNote]=useState(""),[courier,setCourier]=useState(""),[consignment,setConsignment]=useState(""),[tracking,setTracking]=useState("");
 const load=useCallback(async()=>{
  setBusy(true);setError("");
  try{const p=new URLSearchParams({page:String(page),limit:"20"});if(filter)p.set("status",filter);if(search.trim())p.set("search",search.trim());
   const data=await request<OrderList>("/admin/orders?"+p.toString());setOrders(data.orders);setPages(data.pagination.pages||1);setTotal(data.pagination.total);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load orders.");}finally{setBusy(false);}
 },[request,page,filter,search]);
 useEffect(()=>{void Promise.resolve().then(() => load());},[load]);
 function openAction(order:Order){setActive(order);setNextStatus(transitions[order.status]?.[0]??"");setNote("");setCourier("");setConsignment("");setTracking("");}
 async function updateStatus(){
  if(!active||!nextStatus)return;setSaving(true);setError("");setMessage("");
  try{
   const body:Record<string,unknown>={status:nextStatus};
   if(["cancelled","returned"].includes(nextStatus))body.note=note;
   if(nextStatus==="shipped")body.shipment={courierProvider:courier,courierConsignmentId:consignment||undefined,trackingUrl:tracking||undefined};
   await request("/admin/orders/"+active.id+"/status",{method:"PATCH",body});
   setMessage("Order "+active.orderNumber+" updated to "+nextStatus+".");setActive(null);await load();
  }catch(e){setError(e instanceof Error?e.message:"Order update failed.");}finally{setSaving(false);}
 }
 async function collectCod(order:Order){
  const noteValue=window.prompt("Enter COD collection note:");
  if(!noteValue?.trim())return;
  setError("");setMessage("");
  try{await request("/admin/orders/"+order.id+"/cod-payment",{method:"POST",body:{note:noteValue.trim()}});setMessage("COD collection recorded for "+order.orderNumber+".");await load();}
  catch(e){setError(e instanceof Error?e.message:"COD collection failed.");}
 }
 return <div className="admin-page">
  <AdminPageIntro eyebrow="ORDER MANAGEMENT" title="Orders" description="Review order values, fulfillment status and separately record delivered COD collections."/>
  {error&&<AdminNotice tone="error">{error}</AdminNotice>}{message&&<AdminNotice tone="success">{message}</AdminNotice>}
  <section className="admin-panel"><div className="admin-panel-heading"><div><h3>All Orders</h3><p>{total} order record{total===1?"":"s"}</p></div><button className="admin-action-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
   <div className="admin-toolbar"><div className="admin-toolbar-group"><label className="admin-toolbar-search"><Search size={14}/><input className="admin-control" placeholder="Order, customer or phone…" value={search} onChange={e=>{setPage(1);setSearch(e.target.value);}}/></label><select className="admin-control" value={filter} onChange={e=>{setPage(1);setFilter(e.target.value);}}><option value="">All statuses</option>{Object.keys(transitions).map(s=><option key={s} value={s}>{s}</option>)}</select></div></div>
   {busy?<AdminLoading/>:orders.length===0?<AdminTableEmpty>No orders match the current filters.</AdminTableEmpty>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ITEMS</th><th>TOTAL</th><th>PAYMENT</th><th>STATUS</th><th>DATE</th><th>ACTIONS</th></tr></thead><tbody>
    {orders.map(o=><tr key={o.id}><td><strong>{o.orderNumber}</strong><small>{o.paymentMethod.toUpperCase()}</small></td><td><strong>{o.customerName}</strong><small>{o.customerPhoneE164}</small></td><td>{o.itemCount}</td><td><strong>{formatMoney(o.totalPaisa)}</strong></td><td><AdminStatus value={o.paymentStatus}/></td><td><AdminStatus value={o.status}/></td><td>{formatDate(o.createdAt)}</td><td>{(transitions[o.status]?.length??0)>0&&<button className="admin-action-button" onClick={()=>openAction(o)}><ChevronDown size={13}/> Update</button>}{o.status==="delivered"&&o.paymentMethod==="cod"&&o.paymentStatus==="pending"&&<button className="admin-action-button" onClick={()=>void collectCod(o)}><Banknote size={13}/> Collect COD</button>}</td></tr>)}
   </tbody></table></div>}
   <AdminPagination page={page} pages={pages} onChange={setPage}/>
  </section>
  {active&&<section className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">FULFILMENT UPDATE</span><h3>{active.orderNumber}</h3></div><button className="admin-action-button" onClick={()=>setActive(null)}>Close</button></div>
   <div className="admin-detail-grid"><div className="admin-detail-item"><span>Customer</span><strong>{active.customerName}</strong></div><div className="admin-detail-item"><span>Order total</span><strong>{formatMoney(active.totalPaisa)}</strong></div><div className="admin-detail-item"><span>Current status</span><strong>{active.status}</strong></div></div>
   <div className="admin-inline-form" style={{marginTop:16}}>
    <label className="admin-field-label">Next status<select value={nextStatus} onChange={e=>setNextStatus(e.target.value)}>{transitions[active.status].map(s=><option key={s} value={s}>{s}</option>)}</select></label>
    {["cancelled","returned"].includes(nextStatus)&&<label className="admin-field-label admin-field-full">Reason / note<textarea value={note} onChange={e=>setNote(e.target.value)} required minLength={2}/></label>}
    {nextStatus==="shipped"&&<><label className="admin-field-label">Courier provider<input value={courier} onChange={e=>setCourier(e.target.value)} minLength={2}/></label><label className="admin-field-label">Consignment ID<input value={consignment} onChange={e=>setConsignment(e.target.value)}/></label><label className="admin-field-label admin-field-full">Tracking URL (HTTPS)<input type="url" pattern="https://.*" value={tracking} onChange={e=>setTracking(e.target.value)}/></label></>}
    <div className="admin-data-form-actions"><button className="admin-secondary-button" onClick={()=>setActive(null)}>Cancel</button><button className="admin-primary-button" disabled={saving||!nextStatus||(["cancelled","returned"].includes(nextStatus)&&note.trim().length<2)||(nextStatus==="shipped"&&courier.trim().length<2)} onClick={()=>void updateStatus()}>{saving?"Saving…":<><Truck size={15}/> Save transition</>}</button></div>
   </div>
  </section>}
 </div>;
}
