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

test("Owner/Manager catalog publishing and inventory controls preserve catalogue and stock invariants", async (context) => {
  const config = {
    ...loadConfig(),
    MEDIA_STORAGE_ENDPOINT: "https://storage.example.test",
    MEDIA_STORAGE_REGION: "auto",
    MEDIA_STORAGE_BUCKET: "naseer-test-media",
    MEDIA_STORAGE_ACCESS_KEY_ID: "test-access-key",
    MEDIA_STORAGE_SECRET_ACCESS_KEY: "test-secret-key",
    MEDIA_PUBLIC_BASE_URL: "https://cdn.example.test",
  };
  const logger=createLogger("silent"),database=createDatabasePool(config,logger);
  const suffix=randomUUID().replaceAll("-","").slice(0,10);
  const ownerUsername="qa-catalog-owner-"+suffix,ownerEmail=ownerUsername+"@example.test";
  const managerUsername="qa-catalog-manager-"+suffix,managerEmail=managerUsername+"@example.test";
  const ownerPassword=["QA","catalog","owner",suffix,"2026"].join("-");
  const managerPassword=["QA","catalog","manager",suffix,"2026"].join("-");
  const objects = new Map<string, { body: Buffer; contentType: string }>();
  const mediaStorage = {
    putObject: async (input: { key: string; body: Buffer; contentType: string }) => {
      objects.set(input.key, { body: Buffer.from(input.body), contentType: input.contentType });
    },
    deleteObject: async (key: string) => { objects.delete(key); },
  };
  const server=createServer(createApp({config,database,logger,mediaStorage}));
  const cleanup={ownerId:undefined as string|undefined,managerId:undefined as string|undefined,categoryId:undefined as string|undefined,
    productId:undefined as string|undefined,variantId:undefined as string|undefined,mediaId:undefined as string|undefined};

  context.after(async()=>{
    const ids=[cleanup.categoryId,cleanup.productId,cleanup.variantId,cleanup.mediaId].filter((v):v is string=>Boolean(v));
    const admins=[cleanup.ownerId,cleanup.managerId].filter((v):v is string=>Boolean(v));
    if(ids.length) await database.query("DELETE FROM admin_audit_logs WHERE resource_id=ANY($1::UUID[])",[ids]);
    if(admins.length) await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id=ANY($1::UUID[])",[admins]);
    if(cleanup.variantId) await database.query("DELETE FROM inventory_movements WHERE product_variant_id=$1",[cleanup.variantId]);
    if(cleanup.mediaId) await database.query("DELETE FROM product_media WHERE id=$1",[cleanup.mediaId]);
    if(cleanup.variantId) await database.query("DELETE FROM product_variants WHERE id=$1",[cleanup.variantId]);
    if(cleanup.productId) await database.query("DELETE FROM products WHERE id=$1",[cleanup.productId]);
    if(cleanup.categoryId) await database.query("DELETE FROM categories WHERE id=$1",[cleanup.categoryId]);
    if(admins.length) await database.query("DELETE FROM admin_users WHERE id=ANY($1::UUID[])",[admins]);
    if(server.listening) await new Promise<void>((resolve,reject)=>{
      server.close((error)=>error?reject(error):resolve());server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database),[]);
  const owner=await bootstrapInitialOwner(database,{username:ownerUsername,email:ownerEmail,password:ownerPassword});
  cleanup.ownerId=owner.id;
  const managerHash=await hashPassword(managerPassword);
  const manager=await database.query<{id:string}&QueryResultRow>(
    "INSERT INTO admin_users (username,email,password_hash,role) VALUES ($1,$2,$3,'manager') RETURNING id",
    [managerUsername,managerEmail,managerHash]);
  cleanup.managerId=manager.rows[0]?.id;
  assert.ok(cleanup.managerId);

  server.listen(0,"127.0.0.1");await once(server,"listening");
  const address=server.address();
  if(!address||typeof address==="string") throw new Error("Catalog integration server did not bind.");
  const base="http://127.0.0.1:"+address.port,jsonHeaders={"Content-Type":"application/json"};

  const login=await fetch(base+"/api/v1/admin/auth/login",{method:"POST",headers:jsonHeaders,
    body:JSON.stringify({identifier:managerEmail,password:managerPassword})});
  assert.equal(login.status,200);
  const payload=await login.json() as {data:{accessToken:string;admin:{role:string}}};
  assert.equal(payload.data.admin.role,"manager");
  const auth={Authorization:"Bearer "+payload.data.accessToken};

  const unauthorized=await fetch(base+"/api/v1/admin/catalog/categories");
  assert.equal(unauthorized.status,401);

  const categoryResponse=await fetch(base+"/api/v1/admin/catalog/categories",{method:"POST",headers:{...jsonHeaders,...auth},
    body:JSON.stringify({slug:"qa-category-"+suffix,nameEn:"QA Perfumes",nameBn:"কিউএ পারফিউম"})});
  assert.equal(categoryResponse.status,201);
  const categoryPayload=await categoryResponse.json() as {data:{category:{id:string}}};
  cleanup.categoryId=categoryPayload.data.category.id;

  const productResponse=await fetch(base+"/api/v1/admin/catalog/products",{method:"POST",headers:{...jsonHeaders,...auth},
    body:JSON.stringify({categoryId:cleanup.categoryId,slug:"qa-product-"+suffix,nameEn:"QA Perfume",
      nameBn:"কিউএ পারফিউম",shortDescriptionEn:"QA short description",descriptionEn:"QA full description"})});
  assert.equal(productResponse.status,201);
  const productPayload=await productResponse.json() as {data:{product:{id:string;status:string}}};
  cleanup.productId=productPayload.data.product.id;
  assert.equal(productPayload.data.product.status,"draft");

  const blockedPublish=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId,{method:"PATCH",
    headers:{...jsonHeaders,...auth},body:JSON.stringify({status:"published"})});
  assert.equal(blockedPublish.status,409);

  const variantResponse=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId+"/variants",{method:"POST",
    headers:{...jsonHeaders,...auth},body:JSON.stringify({sku:"QA-SKU-"+suffix,sizeMl:50,pricePaisa:150000,isDefault:true})});
  assert.equal(variantResponse.status,201);
  const variantPayload=await variantResponse.json() as {data:{variant:{id:string}}};
  cleanup.variantId=variantPayload.data.variant.id;

  const duplicateSku=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId+"/variants",{method:"POST",
    headers:{...jsonHeaders,...auth},body:JSON.stringify({sku:"QA-SKU-"+suffix,pricePaisa:150000})});
  assert.equal(duplicateSku.status,409);

  const invalidUpload=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId+"/media/upload",{method:"PUT",
    headers:{...auth,"Content-Type":"image/png","X-Image-Alt-En":"QA uploaded bottle image"},body:Buffer.from("not-a-png")});
  assert.equal(invalidUpload.status,415);
  assert.equal(objects.size,0);

  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qT8AAAAASUVORK5CYII=","base64");
  const mediaResponse=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId+"/media/upload",{method:"PUT",
    headers:{...auth,"Content-Type":"image/png","X-Image-Alt-En":"QA uploaded perfume bottle","X-Image-Alt-Bn":encodeURIComponent("কিউএ পারফিউম বোতল")},
    body:png});
  assert.equal(mediaResponse.status,201);
  const mediaPayload=await mediaResponse.json() as {data:{media:{id:string;url:string;mime_type:string;alt_text_bn:string|null;is_primary:boolean}}};
  cleanup.mediaId=mediaPayload.data.media.id;
  assert.equal(mediaPayload.data.media.mime_type,"image/png");
  assert.equal(mediaPayload.data.media.alt_text_bn,"কিউএ পারফিউম বোতল");
  assert.equal(mediaPayload.data.media.is_primary,true);
  assert.match(mediaPayload.data.media.url,/^https:\/\/cdn\.example\.test\/products\//);
  assert.equal(objects.size,1);
  assert.equal([...objects.values()][0]?.contentType,"image/png");
  assert.deepEqual([...objects.values()][0]?.body,png);

  const detailResponse=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId,{headers:auth});
  assert.equal(detailResponse.status,200);
  const detailPayload=await detailResponse.json() as {data:{
    product:{id:string;slug:string;name_en:string};
    variants:Array<{id:string;sku:string;price_paisa:string}>;
    media:Array<{id:string;url:string;is_primary:boolean}>;
  }};
  assert.equal(detailPayload.data.product.id,cleanup.productId);
  assert.equal(detailPayload.data.product.slug,"qa-product-"+suffix);
  assert.equal(detailPayload.data.variants.some((item)=>item.id===cleanup.variantId&&item.sku==="QA-SKU-"+suffix),true);
  assert.equal(detailPayload.data.media.some((item)=>item.id===cleanup.mediaId&&item.is_primary),true);


  const publish=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId,{method:"PATCH",
    headers:{...jsonHeaders,...auth},body:JSON.stringify({status:"published"})});
  assert.equal(publish.status,200);

  const receive=await fetch(base+"/api/v1/admin/inventory/adjustments",{method:"POST",headers:{...jsonHeaders,...auth},
    body:JSON.stringify({variantId:cleanup.variantId,quantityDelta:5,reason:"received",note:"Five units received from supplier."})});
  assert.equal(receive.status,201);

  const directStock=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId+"/variants/"+cleanup.variantId,
    {method:"PATCH",headers:{...jsonHeaders,...auth},body:JSON.stringify({stockOnHand:999})});
  assert.equal(directStock.status,400);

  await database.query("UPDATE product_variants SET stock_reserved=4 WHERE id=$1",[cleanup.variantId]);
  const invalidReduction=await fetch(base+"/api/v1/admin/inventory/adjustments",{method:"POST",headers:{...jsonHeaders,...auth},
    body:JSON.stringify({variantId:cleanup.variantId,quantityDelta:-2,reason:"adjusted",note:"Damaged units removed from stock."})});
  assert.equal(invalidReduction.status,409);

  const archiveReserved=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId,{method:"DELETE",headers:auth});
  assert.equal(archiveReserved.status,409);

  await database.query("UPDATE product_variants SET stock_reserved=0 WHERE id=$1",[cleanup.variantId]);
  const correction=await fetch(base+"/api/v1/admin/inventory/adjustments",{method:"POST",headers:{...jsonHeaders,...auth},
    body:JSON.stringify({variantId:cleanup.variantId,quantityDelta:-1,reason:"adjusted",note:"One damaged unit removed after review."})});
  assert.equal(correction.status,201);

  const categoryDisableWhilePublished=await fetch(base+"/api/v1/admin/catalog/categories/"+cleanup.categoryId,{method:"PATCH",
    headers:{...jsonHeaders,...auth},body:JSON.stringify({isActive:false})});
  assert.equal(categoryDisableWhilePublished.status,409);

  const archive=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId,{method:"DELETE",headers:auth});
  assert.equal(archive.status,200);
  const categoryDisable=await fetch(base+"/api/v1/admin/catalog/categories/"+cleanup.categoryId,{method:"PATCH",
    headers:{...jsonHeaders,...auth},body:JSON.stringify({isActive:false})});
  assert.equal(categoryDisable.status,200);

  const mediaDisable=await fetch(base+"/api/v1/admin/catalog/products/"+cleanup.productId+"/media/"+cleanup.mediaId,{method:"DELETE",headers:auth});
  assert.equal(mediaDisable.status,200);

  const stock=await database.query<{stock_on_hand:number;stock_reserved:number}&QueryResultRow>(
    "SELECT stock_on_hand,stock_reserved FROM product_variants WHERE id=$1",[cleanup.variantId]);
  assert.equal(stock.rows[0]?.stock_on_hand,4);
  assert.equal(stock.rows[0]?.stock_reserved,0);
  const movements=await database.query<{movement_type:string;quantity_delta:number}&QueryResultRow>(
    "SELECT movement_type,quantity_delta FROM inventory_movements WHERE product_variant_id=$1",[cleanup.variantId]);
  assert.ok(movements.rows.some((row)=>row.movement_type==="received"&&row.quantity_delta===5));
  assert.ok(movements.rows.some((row)=>row.movement_type==="adjusted"&&row.quantity_delta===-1));
});
