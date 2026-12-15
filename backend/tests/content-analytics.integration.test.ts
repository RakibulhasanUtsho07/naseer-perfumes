import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { QueryResultRow } from "pg";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { createDatabasePool } from "../src/db/pool.js";
import { runMigrations } from "../src/db/migrate.js";
import { createLogger } from "../src/observability/logger.js";
import { hashPassword } from "../src/modules/auth/auth.security.js";
import { bootstrapInitialOwner } from "../src/modules/admin/bootstrap.js";

test("Owner/Manager content, store settings and analytics APIs enforce publishing and aggregate rules", async (context) => {
 const config=loadConfig(),logger=createLogger("silent"),database=createDatabasePool(config,logger);
 const suffix=randomUUID().replaceAll("-","").slice(0,10);
 const ownerUsername="qa-content-owner-"+suffix,ownerEmail=ownerUsername+"@example.test",ownerPassword=["QA","content","owner",suffix,"2026"].join("-");
 const managerUsername="qa-content-manager-"+suffix,managerEmail=managerUsername+"@example.test",managerPassword=["QA","content","manager",suffix,"2026"].join("-");
 const server=createServer(createApp({config,database,logger}));
 const cleanup={ownerId:undefined as string|undefined,managerId:undefined as string|undefined,pageIds:[] as string[],bannerIds:[] as string[],productIds:[] as string[],orderIds:[] as string[],paymentIds:[] as string[]};
 context.after(async()=>{
  const contentIds=[...cleanup.pageIds,...cleanup.bannerIds];
  if(contentIds.length)await database.query("DELETE FROM admin_audit_logs WHERE resource_id=ANY($1::UUID[])",[contentIds]);
  if(cleanup.pageIds.length)await database.query("DELETE FROM content_pages WHERE id=ANY($1::UUID[])",[cleanup.pageIds]);
  if(cleanup.bannerIds.length)await database.query("DELETE FROM homepage_banners WHERE id=ANY($1::UUID[])",[cleanup.bannerIds]);
  if(cleanup.paymentIds.length)await database.query("DELETE FROM payments WHERE id=ANY($1::UUID[])",[cleanup.paymentIds]);
  if(cleanup.orderIds.length){await database.query("DELETE FROM order_items WHERE order_id=ANY($1::UUID[])",[cleanup.orderIds]);await database.query("DELETE FROM orders WHERE id=ANY($1::UUID[])",[cleanup.orderIds]);}
  if(cleanup.productIds.length)await database.query("DELETE FROM products WHERE id=ANY($1::UUID[])",[cleanup.productIds]);
  if(cleanup.ownerId)await database.query("DELETE FROM site_settings WHERE updated_by_admin_id=$1",[cleanup.ownerId]);
  const admins=[cleanup.ownerId,cleanup.managerId].filter((x):x is string=>Boolean(x));
  if(admins.length){await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id=ANY($1::UUID[])",[admins]);await database.query("DELETE FROM admin_users WHERE id=ANY($1::UUID[])",[admins]);}
  await database.query("DELETE FROM api_rate_limit_buckets");
  if(server.listening)await new Promise<void>((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections();});
  await database.end();
 });
 assert.deepEqual(await runMigrations(database),[]);
 const owner=await bootstrapInitialOwner(database,{username:ownerUsername,email:ownerEmail,password:ownerPassword});cleanup.ownerId=owner.id;
 const managerHash=await hashPassword(managerPassword);
 const manager=await database.query<{id:string}&QueryResultRow>("INSERT INTO admin_users (username,email,password_hash,role) VALUES ($1,$2,$3,'manager') RETURNING id",[managerUsername,managerEmail,managerHash]);
 cleanup.managerId=manager.rows[0]?.id;assert.ok(cleanup.managerId);

 const product=await database.query<{id:string}&QueryResultRow>(
  "INSERT INTO products (slug,name_en,status,published_at) VALUES ($1,'QA Analytics Perfume','published',NOW()) RETURNING id",
  ["qa-analytics-"+suffix]);
 const productId=product.rows[0]?.id;assert.ok(productId);cleanup.productIds.push(productId);
 const orderNumber="NP-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
 const order=await database.query<{id:string}&QueryResultRow>(
  "INSERT INTO orders (order_number,status,payment_status,payment_method,currency,customer_name,customer_phone_e164,shipping_address_snapshot,subtotal_paisa,discount_paisa,shipping_paisa,tax_paisa,total_paisa,idempotency_key) "+
  "VALUES ($1,'delivered','paid','cod','BDT','QA Analytics Customer','+8801712345678',$2::JSONB,10000,0,0,0,10000,$3) RETURNING id",
  [orderNumber,JSON.stringify({recipientName:"QA",addressLine1:"1 QA Road",city:"Dhaka",district:"Dhaka",countryCode:"BD"}),"qa-analytics-"+suffix]);
 const orderId=order.rows[0]?.id;assert.ok(orderId);cleanup.orderIds.push(orderId);
 await database.query("INSERT INTO order_items (order_id,product_id,sku_snapshot,product_name_en_snapshot,unit_price_paisa,quantity,line_total_paisa) VALUES ($1,$2,$3,'QA Analytics Perfume',10000,2,20000)",[orderId,productId,"QA-ANALYTICS-"+suffix]);
 const payment=await database.query<{id:string}&QueryResultRow>(
  "INSERT INTO payments (order_id,method,status,amount_paisa,currency,idempotency_key,paid_at) VALUES ($1,'cod','paid',10000,'BDT',$2,NOW()) RETURNING id",
  [orderId,"qa-analytics-payment-"+suffix]);
 const paymentId=payment.rows[0]?.id;assert.ok(paymentId);cleanup.paymentIds.push(paymentId);
 await database.query("INSERT INTO order_status_history (order_id,from_status,to_status,actor_type,note,created_at) VALUES ($1,'shipped','delivered','system','QA delivered order',NOW())",[orderId]);

 server.listen(0,"127.0.0.1");await once(server,"listening");
 const address=server.address();if(!address||typeof address==="string")throw new Error("Content analytics test server did not bind.");
 const base="http://127.0.0.1:"+address.port,jsonHeaders={"Content-Type":"application/json"};
 const noAuth=await fetch(base+"/api/v1/admin/content/pages");assert.equal(noAuth.status,401);
 const managerLogin=await fetch(base+"/api/v1/admin/auth/login",{method:"POST",headers:jsonHeaders,body:JSON.stringify({identifier:managerEmail,password:managerPassword})});
 assert.equal(managerLogin.status,200);
 const managerPayload=await managerLogin.json() as {data:{accessToken:string;admin:{role:string}}};
 assert.equal(managerPayload.data.admin.role,"manager");
 const managerAuth={Authorization:"Bearer "+managerPayload.data.accessToken};

 const invalidPublish=await fetch(base+"/api/v1/admin/content/pages",{method:"POST",headers:{...jsonHeaders,...managerAuth},
  body:JSON.stringify({slug:"qa-published-"+suffix,titleEn:"QA Published",titleBn:"প্রকাশিত",contentBlocks:[],status:"published"})});
 assert.equal(invalidPublish.status,400);

 const draft=await fetch(base+"/api/v1/admin/content/pages",{method:"POST",headers:{...jsonHeaders,...managerAuth},
  body:JSON.stringify({slug:"qa-about-"+suffix,titleEn:"About QA",titleBn:"আমাদের সম্পর্কে",excerptEn:"An example page",contentBlocks:[{type:"heading",level:2,text:"Our story"},{type:"paragraph",text:"A concise brand story for a test page."}],status:"draft"})});
 assert.equal(draft.status,201);
 const draftPayload=await draft.json() as {data:{page:{id:string;status:string}}};
 cleanup.pageIds.push(draftPayload.data.page.id);assert.equal(draftPayload.data.page.status,"draft");
 const publicDraft=await fetch(base+"/api/v1/content/pages/qa-about-"+suffix);assert.equal(publicDraft.status,404);

 const publish=await fetch(base+"/api/v1/admin/content/pages/"+draftPayload.data.page.id,{method:"PATCH",headers:{...jsonHeaders,...managerAuth},body:JSON.stringify({status:"published"})});
 assert.equal(publish.status,200);
 const publicPage=await fetch(base+"/api/v1/content/pages/qa-about-"+suffix);assert.equal(publicPage.status,200);
 const publicPagePayload=await publicPage.json() as {data:{page:{titleEn:string;contentBlocks:Array<{type:string}>}}};
 assert.equal(publicPagePayload.data.page.titleEn,"About QA");assert.equal(publicPagePayload.data.page.contentBlocks.length,2);

 const duplicateSlug=await fetch(base+"/api/v1/admin/content/pages",{method:"POST",headers:{...jsonHeaders,...managerAuth},
  body:JSON.stringify({slug:"qa-about-"+suffix,titleEn:"Duplicate",titleBn:"ডুপ্লিকেট",contentBlocks:[{type:"paragraph",text:"Content"}],status:"draft"})});
 assert.equal(duplicateSlug.status,409);

 const banner=await fetch(base+"/api/v1/admin/content/banners",{method:"POST",headers:{...jsonHeaders,...managerAuth},
  body:JSON.stringify({titleEn:"QA Summer",titleBn:"কিউএ সামার",imageUrl:"https://assets.example.test/qa-banner.webp",imageAltEn:"Perfume banner",position:1,isActive:true})});
 assert.equal(banner.status,201);
 const bannerPayload=await banner.json() as {data:{banner:{id:string;isActive:boolean}}};
 cleanup.bannerIds.push(bannerPayload.data.banner.id);assert.equal(bannerPayload.data.banner.isActive,true);
 const publicBanners=await fetch(base+"/api/v1/content/banners");assert.equal(publicBanners.status,200);
 const bannerList=await publicBanners.json() as {data:{banners:Array<{id:string}>}};
 assert.ok(bannerList.data.banners.some(x=>x.id===bannerPayload.data.banner.id));

 const storeProfile=await fetch(base+"/api/v1/admin/settings/store",{method:"PUT",headers:{...jsonHeaders,...managerAuth},
  body:JSON.stringify({storeNameEn:"Naseer Perfumes QA",storeNameBn:"নাসির পারফিউমস"})});
 assert.equal(storeProfile.status,403);
 const ownerLogin=await fetch(base+"/api/v1/admin/auth/login",{method:"POST",headers:jsonHeaders,body:JSON.stringify({identifier:ownerEmail,password:ownerPassword})});
 assert.equal(ownerLogin.status,200);
 const ownerPayload=await ownerLogin.json() as {data:{accessToken:string}};
 const ownerAuth={Authorization:"Bearer "+ownerPayload.data.accessToken};
 const storeWrite=await fetch(base+"/api/v1/admin/settings/store",{method:"PUT",headers:{...jsonHeaders,...ownerAuth},
  body:JSON.stringify({storeNameEn:"Naseer Perfumes QA",storeNameBn:"নাসির পারফিউমস",supportEmail:"support@example.test"})});
 assert.equal(storeWrite.status,200);
 const publicStore=await fetch(base+"/api/v1/store/settings");assert.equal(publicStore.status,200);
 const publicStorePayload=await publicStore.json() as {data:{configured:boolean;settings:{storeNameEn:string;supportEmail:string}}};
 assert.equal(publicStorePayload.data.configured,true);assert.equal(publicStorePayload.data.settings.storeNameEn,"Naseer Perfumes QA");
 assert.equal(publicStorePayload.data.settings.supportEmail,"support@example.test");

 const analytics=await fetch(base+"/api/v1/admin/analytics/overview?from=2026-12-01&to=2026-12-31",{headers:managerAuth});
 assert.equal(analytics.status,200);
 const analyticsPayload=await analytics.json() as {data:{range:{days:number};summary:{orderCount:number;deliveredOrders:number;collectedRevenuePaisa:number;newCustomers:number};topProducts:Array<{productNameEn:string;unitsDelivered:number}>}};
 assert.equal(analyticsPayload.data.range.days,31);
 assert.ok(analyticsPayload.data.summary.orderCount>=1);
 assert.ok(analyticsPayload.data.summary.deliveredOrders>=1);
 assert.ok(analyticsPayload.data.summary.collectedRevenuePaisa>=10000);
 assert.ok(analyticsPayload.data.topProducts.some(x=>x.productNameEn==="QA Analytics Perfume"&&x.unitsDelivered===2));
 const tooWide=await fetch(base+"/api/v1/admin/analytics/overview?from=2025-01-01&to=2026-12-31",{headers:managerAuth});
 assert.equal(tooWide.status,400);
 const reversed=await fetch(base+"/api/v1/admin/analytics/overview?from=2026-12-31&to=2026-12-01",{headers:managerAuth});
 assert.equal(reversed.status,400);
});
