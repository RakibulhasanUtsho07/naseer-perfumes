"use client";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowUpRight,Banknote,ShoppingBag,Package,Users,ClipboardList,Warehouse,RefreshCw,Percent,Star,FileText,BarChart3} from "lucide-react";
import {useAdminAuth} from "@/components/admin/AdminAuthProvider";
import {AdminNotice,AdminLoading,AdminPageIntro,AdminStatus,formatMoney,formatDate} from "@/components/admin/AdminDataUI";

type Overview={summary:{orderCount:number;deliveredOrders:number;cancelledOrders:number;openOrders:number;newCustomers:number;collectedRevenuePaisa:number};ordersByDay:Array<{date:string;orders:number;collectedRevenuePaisa:number}>};
type CountList={pagination:{total:number};products?:Array<{id:string;name_en:string;slug:string}>;customers?:Array<{id:string}>};
type OrderList={orders:Array<{id:string;orderNumber:string;customerName:string;status:string;totalPaisa:string;createdAt:string}>;pagination:{total:number}};
const cards=[{label:"Total revenue collected",key:"revenue",icon:Banknote},{label:"Total orders",key:"orders",icon:ShoppingBag},{label:"Total products",key:"products",icon:Package},{label:"Total customers",key:"customers",icon:Users}];
const setup=[{title:"Manage products",description:"Edit catalogue, variants, media and stock.",href:"/admin/products",icon:Package},{title:"Manage fulfilment",description:"Review orders and update delivery status.",href:"/admin/orders",icon:ClipboardList},{title:"Control inventory",description:"Track on-hand and reserved stock.",href:"/admin/inventory",icon:Warehouse},{title:"Manage promotions",description:"Create coupon campaigns.",href:"/admin/coupons",icon:Percent},{title:"Moderate reviews",description:"Approve or reject verified-purchase reviews.",href:"/admin/reviews",icon:Star},{title:"Store content",description:"Publish pages and homepage banners.",href:"/admin/content",icon:FileText},{title:"View analytics",description:"Explore sales and operational reporting.",href:"/admin/analytics",icon:BarChart3}];
export default function AdminDashboard(){
 const {request}=useAdminAuth();const [overview,setOverview]=useState<Overview|null>(null),[orders,setOrders]=useState<OrderList["orders"]>([]),[products,setProducts]=useState(0),[customers,setCustomers]=useState(0),[busy,setBusy]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{setBusy(true);setError("");try{const to=new Date().toISOString().slice(0,10),from=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
  const [a,o,p,c]=await Promise.all([
   request<Overview>("/admin/analytics/overview?"+new URLSearchParams({from,to})),
   request<OrderList>("/admin/orders?page=1&limit=5"),
   request<CountList>("/admin/catalog/products?page=1&limit=1"),
   request<CountList>("/admin/customers?page=1&limit=1"),
  ]);setOverview(a);setOrders(o.orders);setProducts(p.pagination.total);setCustomers(c.pagination.total);
 }catch(e){setError(e instanceof Error?e.message:"Dashboard data could not be loaded.");}finally{setBusy(false);}},[request]);
 useEffect(()=>{void Promise.resolve().then(() => load());},[load]);
 const values={revenue:overview?formatMoney(overview.summary.collectedRevenuePaisa):"—",orders:overview?.summary.orderCount.toLocaleString()??"—",products:products.toLocaleString(),customers:customers.toLocaleString()};
 return <div className="admin-page"><AdminPageIntro eyebrow="STORE OVERVIEW" title="Welcome to your workspace." description="A live view of your Naseer Perfumes store operations." action={<button className="admin-action-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh data</button>}/>
 {error&&<AdminNotice tone="error">{error}</AdminNotice>}
 {busy?<AdminLoading label="Loading dashboard metrics…"/>:<section className="admin-metrics-grid">{cards.map(m=>{const Icon=m.icon;return <article key={m.key} className="admin-metric-card admin-metric-card--live"><div className="admin-metric-top"><span>{m.label}</span><div className="admin-metric-icon"><Icon size={18}/></div></div><strong className="admin-metric-value">{values[m.key as keyof typeof values]}</strong><span className="admin-metric-note">{m.key==="revenue"?"Paid payment records only":m.key==="orders"?(overview?.summary.deliveredOrders??0)+" delivered · "+(overview?.summary.openOrders??0)+" open":"Current record count"}</span></article>;})}</section>}
 <div className="admin-dashboard-grid">
  <section className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">STORE ACTIVITY</span><h3>Recent Orders</h3></div><Link href="/admin/orders">View orders <ArrowUpRight size={15}/></Link></div>
   {busy?<AdminLoading/>:orders.length===0?<div className="admin-table-empty">No orders have been recorded yet.</div>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><strong>{o.orderNumber}</strong><small>{formatDate(o.createdAt)}</small></td><td>{o.customerName}</td><td>{formatMoney(o.totalPaisa)}</td><td><AdminStatus value={o.status}/></td></tr>)}</tbody></table></div>}
  </section>
  <section className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">GETTING STARTED</span><h3>Management workspace</h3></div></div><div className="admin-setup-list">{setup.map(item=>{const Icon=item.icon;return <Link href={item.href} key={item.href} className="admin-setup-item"><div className="admin-setup-icon"><Icon size={17}/></div><div><strong>{item.title}</strong><small>{item.description}</small></div><ArrowUpRight size={14}/></Link>;})}</div></section>
 </div>
 <div className="admin-preview-notice"><strong>Reporting note</strong><p>Revenue shows paid payment rows only. Orders awaiting COD collection are not included as collected revenue. Dashboard analytics cover the most recent 30 calendar days.</p></div>
 </div>;
}
