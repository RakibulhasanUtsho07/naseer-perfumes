import { Router } from "express";
import { z } from "zod";
import type { Pool, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";

const dateValue=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value)=>{
 const date=new Date(value+"T00:00:00.000Z");
 return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
},{message:"Use a real calendar date in YYYY-MM-DD format."});
const querySchema=z.object({from:dateValue.optional(),to:dateValue.optional()}).strict();
function safeInteger(value:string|number):number{
 const parsed=BigInt(value);
 if(parsed<0n||parsed>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Analytics amount exceeds the safe integer range.");
 return Number(parsed);
}
function addDays(value:string,days:number):string{
 const date=new Date(value+"T00:00:00.000Z");
 date.setUTCDate(date.getUTCDate()+days);
 return date.toISOString().slice(0,10);
}
function defaultRange(){
 const to=new Date().toISOString().slice(0,10);
 return {from:addDays(to,-29),to};
}
export function createAdminAnalyticsRouter(database:Pick<Pool,"query">,config:AppConfig):Router{
 const router=Router();
 router.get("/overview",async(request,response)=>{
  await requireAdminRole(database,config,request.header("authorization"),["owner","manager"]);
  const input=querySchema.safeParse(request.query);
  if(!input.success)throw badRequest("The analytics date range is invalid.",{
   fields:input.error.issues.map(issue=>({field:issue.path.join("."),message:issue.message}))});
  const fallback=defaultRange();
  const from=input.data.from??fallback.from;
  const to=input.data.to??fallback.to;
  if(from>to)throw badRequest("The analytics start date must not be after the end date.");
  const dayCount=Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/86_400_000)+1;
  if(dayCount>366)throw badRequest("Analytics date ranges cannot exceed 366 days.");

  const [summary,daily,topProducts,newCustomers]=await Promise.all([
   database.query<{
    orderCount:number;deliveredOrders:number;cancelledOrders:number;openOrders:number;
    orderValuePaisa:string;collectedRevenuePaisa:string;paidPaymentCount:number;
   }&QueryResultRow>(
    "SELECT COUNT(*)::INT AS \"orderCount\",COUNT(*) FILTER(WHERE status='delivered')::INT AS \"deliveredOrders\","+
    "COUNT(*) FILTER(WHERE status='cancelled')::INT AS \"cancelledOrders\","+
    "COUNT(*) FILTER(WHERE status IN ('pending','confirmed','processing','shipped'))::INT AS \"openOrders\","+
    "COALESCE(SUM(total_paisa) FILTER(WHERE status NOT IN ('cancelled','returned')),0)::TEXT AS \"orderValuePaisa\" "+
    "FROM orders WHERE created_at >= $1::DATE AND created_at < ($2::DATE+INTERVAL '1 day')",
    [from,to]),
   database.query(
    "WITH days AS (SELECT generate_series($1::DATE,$2::DATE,INTERVAL '1 day')::DATE AS day), "+
    "orders_daily AS (SELECT created_at::DATE AS day,COUNT(*)::INT AS orders FROM orders "+
    "WHERE created_at >= $1::DATE AND created_at < ($2::DATE+INTERVAL '1 day') GROUP BY created_at::DATE), "+
    "payments_daily AS (SELECT paid_at::DATE AS day,COALESCE(SUM(amount_paisa),0)::TEXT AS collected_paisa "+
    "FROM payments WHERE status='paid' AND paid_at >= $1::DATE AND paid_at < ($2::DATE+INTERVAL '1 day') GROUP BY paid_at::DATE) "+
    "SELECT days.day::TEXT AS date,COALESCE(orders_daily.orders,0)::INT AS orders,"+
    "COALESCE(payments_daily.collected_paisa,'0') AS \"collectedRevenuePaisa\" FROM days "+
    "LEFT JOIN orders_daily USING(day) LEFT JOIN payments_daily USING(day) ORDER BY days.day",
    [from,to]),
   database.query(
    "SELECT products.id AS \"productId\",COALESCE(products.name_en,MAX(order_items.product_name_en_snapshot)) AS \"productNameEn\","+
    "SUM(order_items.quantity)::INT AS \"unitsDelivered\",COUNT(DISTINCT orders.id)::INT AS \"deliveredOrders\" "+
    "FROM order_status_history history JOIN orders ON orders.id=history.order_id "+
    "JOIN order_items ON order_items.order_id=orders.id LEFT JOIN products ON products.id=order_items.product_id "+
    "WHERE history.to_status='delivered' AND history.created_at >= $1::DATE "+
    "AND history.created_at < ($2::DATE+INTERVAL '1 day') "+
    "GROUP BY products.id,COALESCE(products.name_en,order_items.product_name_en_snapshot) "+
    "ORDER BY \"unitsDelivered\" DESC,\"productNameEn\" ASC LIMIT 10",
    [from,to]),
   database.query<{total:number}&QueryResultRow>(
    "SELECT COUNT(*)::INT AS total FROM customers WHERE created_at >= $1::DATE "+
    "AND created_at < ($2::DATE+INTERVAL '1 day') AND deleted_at IS NULL",[from,to])
  ]);
  const totals=summary.rows[0];
  const paymentTotals=await database.query<{amount:string;count:number}&QueryResultRow>(
   "SELECT COALESCE(SUM(amount_paisa),0)::TEXT AS amount,COUNT(*)::INT AS count FROM payments "+
   "WHERE status='paid' AND paid_at >= $1::DATE AND paid_at < ($2::DATE+INTERVAL '1 day')",[from,to]);
  const collected=paymentTotals.rows[0]?.amount??"0";
  const paidCount=paymentTotals.rows[0]?.count??0;
  const orderValue=totals?.orderValuePaisa??"0";
  const eligibleOrders=(totals?.orderCount??0)-(totals?.cancelledOrders??0);
  response.setHeader("Cache-Control","no-store");
  response.json({data:{
   range:{from,to,days:dayCount},
   summary:{
    orderCount:totals?.orderCount??0,
    deliveredOrders:totals?.deliveredOrders??0,
    cancelledOrders:totals?.cancelledOrders??0,
    openOrders:totals?.openOrders??0,
    newCustomers:newCustomers.rows[0]?.total??0,
    orderValuePaisa:safeInteger(orderValue),
    collectedRevenuePaisa:safeInteger(collected),
    paidPaymentCount:paidCount,
    averageOrderValuePaisa:eligibleOrders>0?Math.round(safeInteger(orderValue)/eligibleOrders):0
   },
   ordersByDay:daily.rows.map(row=>({
    date:String(row.date),orders:Number(row.orders),collectedRevenuePaisa:safeInteger(String(row.collectedRevenuePaisa))
   })),
   topProducts:topProducts.rows
  }});
 });
 return router;
}
