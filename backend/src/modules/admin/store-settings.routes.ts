import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";

type Database=Pick<Pool,"query"|"connect">;
type Transaction=Pick<PoolClient,"query"|"release">;
const httpsUrl=z.string().url().refine((value)=>value.startsWith("https://"),{message:"URLs must use HTTPS."});
const storeSettingsSchema=z.object({
  storeNameEn:z.string().trim().min(2).max(120),
  storeNameBn:z.string().trim().min(2).max(120),
  supportEmail:z.string().trim().email().max(254).nullable().optional(),
  supportPhone:z.string().trim().regex(/^\+8801[3-9]\d{8}$/).nullable().optional(),
  whatsappNumber:z.string().trim().regex(/^\+8801[3-9]\d{8}$/).nullable().optional(),
  logoUrl:httpsUrl.nullable().optional(),
  faviconUrl:httpsUrl.nullable().optional(),
  facebookUrl:httpsUrl.nullable().optional(),
  instagramUrl:httpsUrl.nullable().optional(),
  tiktokUrl:httpsUrl.nullable().optional(),
  addressEn:z.string().trim().max(500).nullable().optional(),
  addressBn:z.string().trim().max(500).nullable().optional(),
}).strict();
type StoreSettings=z.infer<typeof storeSettingsSchema>;
async function transaction<T>(database:Database,callback:(client:Transaction)=>Promise<T>):Promise<T>{
  const client=await database.connect();try{await client.query("BEGIN");try{const result=await callback(client);await client.query("COMMIT");return result;}
  catch(error){await client.query("ROLLBACK");throw error;}}finally{client.release();}
}
function parse<T>(schema:z.ZodType<T>,value:unknown):T{
  const result=schema.safeParse(value);if(!result.success)throw badRequest("The store settings are invalid.",{
    fields:result.error.issues.map(issue=>({field:issue.path.join("."),message:issue.message}))});
  return result.data;
}
export function createAdminStoreSettingsRouter(database:Database,config:AppConfig):Router{
 const router=Router();
 router.get("/store",async(request,response)=>{
  await requireAdminRole(database,config,request.header("authorization"),["owner"]);
  const result=await database.query<{value:unknown}&QueryResultRow>("SELECT value FROM site_settings WHERE key='store_profile' LIMIT 1");
  const row=result.rows[0];
  const settings=row?parse(storeSettingsSchema,row.value):null;
  response.setHeader("Cache-Control","no-store");
  response.json({data:{configured:settings!==null,settings}});
 });
 router.put("/store",async(request,response)=>{
  const actor=await requireAdminRole(database,config,request.header("authorization"),["owner"]);
  const settings=parse(storeSettingsSchema,request.body);
  await transaction(database,async(client)=>{
   await client.query("SELECT pg_advisory_xact_lock(hashtext('naseer'),hashtext('store-profile'))");
   const previous=await client.query<{value:unknown}&QueryResultRow>("SELECT value FROM site_settings WHERE key='store_profile' FOR UPDATE");
   await client.query(
    "INSERT INTO site_settings (key,value,is_public,updated_by_admin_id) VALUES ('store_profile',$1::JSONB,TRUE,$2) "+
    "ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,is_public=TRUE,updated_by_admin_id=EXCLUDED.updated_by_admin_id,updated_at=NOW()",
    [JSON.stringify(settings),actor.admin.id]);
   await client.query(
    "INSERT INTO admin_audit_logs (admin_user_id,action,resource_type,resource_id,changes) "+
    "VALUES ($1,'store_settings_updated','site_setting',NULL,$2::JSONB)",
    [actor.admin.id,JSON.stringify({before:previous.rows[0]?.value??null,after:settings})]);
  });
  response.setHeader("Cache-Control","no-store");
  response.json({data:{configured:true,settings}});
 });
 return router;
}
export function createPublicStoreSettingsRouter(database:Pick<Pool,"query">):Router{
 const router=Router();
 router.get("/",async(_request,response)=>{
  const result=await database.query<{value:unknown}&QueryResultRow>(
   "SELECT value FROM site_settings WHERE key='store_profile' AND is_public=TRUE LIMIT 1");
  const row=result.rows[0];
  const settings=row?parse(storeSettingsSchema,row.value):null;
  response.setHeader("Cache-Control","public, max-age=60, stale-while-revalidate=300");
  response.json({data:{configured:settings!==null,settings}});
 });
 return router;
}
