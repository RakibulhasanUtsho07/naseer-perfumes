"use client";

import {useCallback,useEffect,useMemo,useState} from "react";
import {BarChart3,RefreshCw,TrendingUp,ShoppingBag,Users,Wallet} from "lucide-react";
import {useAdminAuth} from "@/components/admin/AdminAuthProvider";
import {AdminNotice,AdminLoading,AdminPageIntro,formatMoney} from "@/components/admin/AdminDataUI";

type Analytics={range:{from:string;to:string;days:number};summary:{orderCount:number;deliveredOrders:number;cancelledOrders:number;openOrders:number;newCustomers:number;orderValuePaisa:number;collectedRevenuePaisa:number;paidPaymentCount:number;averageOrderValuePaisa:number};ordersByDay:Array<{date:string;orders:number;collectedRevenuePaisa:number}>;topProducts:Array<{productId:string|null;productNameEn:string;unitsDelivered:number;deliveredOrders:number}>};
const day=(d:Date)=>d.toISOString().slice(0,10);
export default function AdminAnalyticsPage(){
 const {request}=useAdminAuth();
 const [from,setFrom]=useState(""),[to,setTo]=useState(""),[data,setData]=useState<Analytics|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState("");
 useEffect(()=>{void Promise.resolve().then(()=>{const now=Date.now();setTo(day(new Date(now)));setFrom(day(new Date(now-29*86400000)));});},[]);
 const load=useCallback(async()=>{if(!from||!to)return;setBusy(true);setError("");try{const q=new URLSearchParams({from,to});setData(await request<Analytics>("/admin/analytics/overview?"+q.toString()));}catch(e){setError(e instanceof Error?e.message:"Analytics could not be loaded.");}finally{setBusy(false);}},[request,from,to]);
 useEffect(()=>{void Promise.resolve().then(() => load());},[load]);
 const maxOrders=useMemo(()=>Math.max(1,...(data?.ordersByDay.map(v=>v.orders)??[])),[data]);
 return <div className="admin-page"><AdminPageIntro eyebrow="BUSINESS INTELLIGENCE" title="Analytics" description="Operational dashboard derived from order, customer, delivery and paid-payment records."/>
 {error&&<AdminNotice tone="error">{error}</AdminNotice>}
 <section className="admin-panel"><div className="admin-panel-heading"><div><h3>Reporting period</h3><p>Choose a date range up to 366 days.</p></div><button className="admin-action-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div><div className="admin-toolbar"><div className="admin-toolbar-group"><label className="admin-field-label">From<input className="admin-control" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="admin-field-label">To<input className="admin-control" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div></div></section>
 {busy?<AdminLoading label="Calculating operational metrics…"/>:data&&<>
 <section className="admin-metrics-grid">
  {[{label:"Collected revenue",value:formatMoney(data.summary.collectedRevenuePaisa),note:data.summary.paidPaymentCount+" paid payments",icon:Wallet},{label:"Orders",value:String(data.summary.orderCount),note:data.summary.deliveredOrders+" delivered",icon:ShoppingBag},{label:"Open orders",value:String(data.summary.openOrders),note:data.summary.cancelledOrders+" cancelled",icon:TrendingUp},{label:"New customers",value:String(data.summary.newCustomers),note:"Registered in selected period",icon:Users}].map(m=>{const Icon=m.icon;return <article className="admin-metric-card admin-metric-card--live" key={m.label}><div className="admin-metric-top"><span>{m.label}</span><div className="admin-metric-icon"><Icon size={18}/></div></div><strong className="admin-metric-value">{m.value}</strong><span className="admin-metric-note">{m.note}</span></article>;})}
 </section>
 <div className="admin-detail-grid"><div className="admin-detail-item"><span>Order value (excl. cancelled/returned)</span><strong>{formatMoney(data.summary.orderValuePaisa)}</strong></div><div className="admin-detail-item"><span>Average order value</span><strong>{formatMoney(data.summary.averageOrderValuePaisa)}</strong></div><div className="admin-detail-item"><span>Period</span><strong>{data.range.days} days</strong></div></div>
 <div className="admin-dashboard-grid">
  <section className="admin-panel"><div className="admin-panel-heading"><div><h3>Orders by day</h3><p>Daily order count during selected range.</p></div><BarChart3 size={18}/></div><div className="admin-analytics-chart">{data.ordersByDay.filter((_,i)=>data.range.days<=31||i%Math.ceil(data.range.days/31)===0).map(v=><div className="admin-analytics-bar-row" key={v.date}><span>{v.date.slice(5)}</span><div className="admin-analytics-track"><div className="admin-analytics-fill" style={{width:(v.orders/maxOrders*100)+"%"}}/></div><strong>{v.orders}</strong></div>)}</div></section>
  <section className="admin-panel"><div className="admin-panel-heading"><div><h3>Top products</h3><p>Based on delivered status history and delivered units.</p></div></div>{data.topProducts.length===0?<div className="admin-table-empty">No delivered product rows in this period.</div>:data.topProducts.map(p=><div className="admin-content-row" key={p.productId??p.productNameEn}><div><strong>{p.productNameEn}</strong><small>{p.deliveredOrders} delivered orders</small></div><strong>{p.unitsDelivered} units</strong></div>)}</section>
 </div>
 <section className="admin-panel"><div className="admin-panel-heading"><div><h3>Collected payments per day</h3><p>Paid payment records only; unsettled COD is excluded.</p></div></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>DATE</th><th>ORDERS</th><th>COLLECTED</th></tr></thead><tbody>{data.ordersByDay.slice(-14).reverse().map(d=><tr key={d.date}><td>{d.date}</td><td>{d.orders}</td><td>{formatMoney(d.collectedRevenuePaisa)}</td></tr>)}</tbody></table></div></section>
 </>}
 </div>;
}
