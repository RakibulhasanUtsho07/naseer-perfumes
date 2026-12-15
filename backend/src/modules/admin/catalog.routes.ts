import { raw, Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "./admin.service.js";
import { createS3MediaStorage, detectImageExtension, type MediaStorage } from "./media-storage.js";

type DB = Pick<Pool, "query" | "connect">;
type Tx = Pick<PoolClient, "query" | "release">;
const slug = z.string().trim().min(2).max(140).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const httpsUrl = z.string().url().refine((value) => value.startsWith("https://"));
const roles = ["owner", "manager"] as const;

function parse<T>(schema: z.ZodType<T>, body: unknown, name: string): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest("The " + name + " payload is invalid.", {
      fields: result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    });
  }
  return result.data;
}
function uuid(value: string | undefined, name: string): string {
  const result = z.string().uuid().safeParse(value);
  if (!result.success) throw badRequest("The " + name + " is invalid.");
  return result.data;
}
function unique(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}
async function transaction<T>(db: DB, run: (client: Tx) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    try {
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}
async function audit(client: Tx, adminId: string, action: string, type: string, id: string | null, changes: unknown) {
  await client.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id, changes) VALUES ($1,$2,$3,$4,$5::JSONB)",
    [adminId, action, type, id, JSON.stringify(changes)],
  );
}

const categoryCreate = z.object({
  slug: slug.max(120), nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().max(120).nullable().optional(),
  descriptionEn: z.string().trim().max(5000).nullable().optional(),
  descriptionBn: z.string().trim().max(5000).nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
  position: z.number().int().min(0).max(100000).optional(),
}).strict();
const categoryPatch = categoryCreate.partial().extend({ isActive: z.boolean().optional() }).strict();

const productCreate = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  slug,
  nameEn: z.string().trim().min(2).max(180),
  nameBn: z.string().trim().max(180).nullable().optional(),
  shortDescriptionEn: z.string().trim().max(500).nullable().optional(),
  shortDescriptionBn: z.string().trim().max(500).nullable().optional(),
  descriptionEn: z.string().trim().max(20000).nullable().optional(),
  descriptionBn: z.string().trim().max(20000).nullable().optional(),
  fragranceFamily: z.string().trim().max(80).nullable().optional(),
  concentration: z.string().trim().max(40).nullable().optional(),
  gender: z.string().trim().max(40).nullable().optional(),
  manufacturer: z.string().trim().max(180).nullable().optional(),
  model3dUrl: httpsUrl.nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
}).strict();
const productPatch = productCreate.partial().extend({ status: z.enum(["draft", "published"]).optional() }).strict();
const variantCreate = z.object({
  sku: z.string().trim().min(2).max(80).regex(/^[A-Za-z0-9._-]+$/),
  sizeMl: z.number().positive().max(100000).nullable().optional(),
  pricePaisa: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  compareAtPricePaisa: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  isDefault: z.boolean().optional(),
  position: z.number().int().min(0).max(100000).optional(),
}).strict().superRefine((value, context) => {
  if (value.compareAtPricePaisa !== undefined && value.compareAtPricePaisa !== null && value.compareAtPricePaisa < value.pricePaisa) {
    context.addIssue({ code: "custom", path: ["compareAtPricePaisa"], message: "Compare-at price must be greater than or equal to the selling price." });
  }
});
const variantPatch = z.object({
  pricePaisa: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
  compareAtPricePaisa: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  position: z.number().int().min(0).max(100000).optional(),
}).strict();
const mediaCreate = z.object({
  assetKind: z.enum(["image", "model_3d"]), url: httpsUrl,
  altTextEn: z.string().trim().min(4).max(300).optional(),
  altTextBn: z.string().trim().max(300).nullable().optional(),
  mimeType: z.string().trim().max(100).optional(),
  isPrimary: z.boolean().optional(),
  position: z.number().int().min(0).max(100000).optional(),
}).strict().superRefine((value, context) => {
  if (value.assetKind === "image" && !value.altTextEn) {
    context.addIssue({ code: "custom", path: ["altTextEn"], message: "Image alt text is required." });
  }
  if (value.assetKind === "model_3d" && value.isPrimary) {
    context.addIssue({ code: "custom", path: ["isPrimary"], message: "Only image media can be primary." });
  }
});

async function requirePublishable(client: Tx, productId: string, product: {
  categoryId: string | null; nameEn: string; nameBn: string | null;
  shortDescriptionEn: string | null; descriptionEn: string | null;
}) {
  if (!product.categoryId || !product.nameEn.trim() || !product.nameBn?.trim() ||
      !product.shortDescriptionEn?.trim() || !product.descriptionEn?.trim()) {
    throw new ApiError(409, "PRODUCT_CONTENT_INCOMPLETE", "Publishing requires an active category, English and Bangla names, short description and full description.");
  }
  const category = await client.query("SELECT id FROM categories WHERE id=$1 AND is_active=TRUE", [product.categoryId]);
  if (!category.rows[0]) throw new ApiError(409, "PRODUCT_CATEGORY_INACTIVE", "Choose an active category before publishing.");
  const count = await client.query<{ variants: number; images: number } & QueryResultRow>(
    "SELECT (SELECT COUNT(*)::INT FROM product_variants WHERE product_id=$1 AND is_active=TRUE) AS variants, " +
    "(SELECT COUNT(*)::INT FROM product_media WHERE product_id=$1 AND is_active=TRUE AND asset_kind='image' AND is_primary=TRUE AND NULLIF(BTRIM(alt_text_en),'') IS NOT NULL) AS images",
    [productId],
  );
  if ((count.rows[0]?.variants ?? 0) < 1 || (count.rows[0]?.images ?? 0) < 1) {
    throw new ApiError(409, "PRODUCT_PUBLICATION_REQUIREMENTS_MISSING", "Publishing requires an active variant and a primary image with alt text.");
  }
}

export function createAdminCatalogRouter(
  db: DB,
  config: AppConfig,
  mediaStorage: MediaStorage | null = createS3MediaStorage(config),
): Router {
  const router = Router();

  router.get("/categories", async (req, res) => {
    await requireAdminRole(db, config, req.header("authorization"), [...roles]);
    const rows = await db.query(
      "SELECT id,parent_id,slug,name_en,name_bn,description_en,description_bn,position,is_active " +
      "FROM categories ORDER BY position,name_en",
    );
    res.setHeader("Cache-Control", "no-store");
    res.json({ data: { categories: rows.rows } });
  });

  router.post("/categories", async (req, res) => {
    const actor = await requireAdminRole(db, config, req.header("authorization"), [...roles]);
    const input = parse(categoryCreate, req.body, "category");
    try {
      const category = await transaction(db, async (client) => {
        const result = await client.query(
          "INSERT INTO categories (slug,name_en,name_bn,description_en,description_bn,parent_id,position) " +
          "VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,slug,name_en,name_bn,parent_id,is_active",
          [input.slug,input.nameEn,input.nameBn ?? null,input.descriptionEn ?? null,input.descriptionBn ?? null,input.parentId ?? null,input.position ?? 0],
        );
        const row = result.rows[0];
        if (!row) throw new Error("Category insert did not return a row.");
        await audit(client, actor.admin.id, "category_created", "category", row.id, { slug: input.slug });
        return row;
      });
      res.status(201).json({ data: { category } });
    } catch (error) {
      if (unique(error)) throw new ApiError(409, "CATEGORY_SLUG_ALREADY_EXISTS", "A category with this slug already exists.");
      throw error;
    }
  });

  router.patch("/categories/:categoryId", async (req, res) => {
    const actor = await requireAdminRole(db, config, req.header("authorization"), [...roles]);
    const id = uuid(req.params.categoryId, "category ID");
    const input = parse(categoryPatch, req.body, "category update");
    if (Object.keys(input).length === 0) throw badRequest("Provide a category field to update.");
    try {
      const category = await transaction(db, async (client) => {
        const selected = await client.query<{
          id: string; slug: string; name_en: string; name_bn: string | null; description_en: string | null;
          description_bn: string | null; parent_id: string | null; position: number; is_active: boolean;
        } & QueryResultRow>(
          "SELECT id,slug,name_en,name_bn,description_en,description_bn,parent_id,position,is_active FROM categories WHERE id=$1 FOR UPDATE",
          [id],
        );
        const current = selected.rows[0];
        if (!current) throw new ApiError(404, "CATEGORY_NOT_FOUND", "The category was not found.");
        if (input.isActive === false && current.is_active) {
          const published = await client.query("SELECT id FROM products WHERE category_id=$1 AND status='published' AND deleted_at IS NULL LIMIT 1", [id]);
          if (published.rows.length) throw new ApiError(409, "CATEGORY_HAS_PUBLISHED_PRODUCTS", "Archive or move published products before deactivating this category.");
        }
        const next = {
          slug: input.slug === undefined ? current.slug : input.slug,
          nameEn: input.nameEn === undefined ? current.name_en : input.nameEn,
          nameBn: input.nameBn === undefined ? current.name_bn : input.nameBn,
          descriptionEn: input.descriptionEn === undefined ? current.description_en : input.descriptionEn,
          descriptionBn: input.descriptionBn === undefined ? current.description_bn : input.descriptionBn,
          parentId: input.parentId === undefined ? current.parent_id : input.parentId,
          position: input.position === undefined ? current.position : input.position,
          isActive: input.isActive === undefined ? current.is_active : input.isActive,
        };
        const updated = await client.query(
          "UPDATE categories SET slug=$1,name_en=$2,name_bn=$3,description_en=$4,description_bn=$5,parent_id=$6,position=$7,is_active=$8,updated_at=NOW() " +
          "WHERE id=$9 RETURNING id,slug,name_en,name_bn,parent_id,is_active",
          [next.slug,next.nameEn,next.nameBn,next.descriptionEn,next.descriptionBn,next.parentId,next.position,next.isActive,id],
        );
        const row = updated.rows[0];
        if (!row) throw new Error("Category update did not return a row.");
        await audit(client, actor.admin.id, "category_updated", "category", id, { before: current, after: next });
        return row;
      });
      res.json({ data: { category } });
    } catch (error) {
      if (unique(error)) throw new ApiError(409, "CATEGORY_SLUG_ALREADY_EXISTS", "A category with this slug already exists.");
      throw error;
    }
  });


  router.get("/products/:productId", async (req, res) => {
    await requireAdminRole(db, config, req.header("authorization"), [...roles]);
    const id = uuid(req.params.productId, "product ID");
    const selected = await db.query(
      "SELECT id,category_id,slug,name_en,name_bn,short_description_en,short_description_bn," +
      "description_en,description_bn,fragrance_family,concentration,gender,manufacturer,model_3d_url," +
      "tags,status::TEXT AS status,published_at,updated_at FROM products " +
      "WHERE id=$1 AND deleted_at IS NULL LIMIT 1",
      [id],
    );
    const product = selected.rows[0];
    if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "The product was not found.");
    const [variants, media] = await Promise.all([
      db.query(
        "SELECT id,sku,size_ml::TEXT AS size_ml,price_paisa::TEXT AS price_paisa," +
        "compare_at_price_paisa::TEXT AS compare_at_price_paisa,stock_on_hand,stock_reserved," +
        "is_default,is_active,position FROM product_variants WHERE product_id=$1 " +
        "ORDER BY position,id",
        [id],
      ),
      db.query(
        "SELECT id,asset_kind::TEXT AS asset_kind,url,alt_text_en,alt_text_bn,mime_type," +
        "is_primary,is_active,position FROM product_media WHERE product_id=$1 " +
        "ORDER BY is_primary DESC,position,id",
        [id],
      ),
    ]);
    res.setHeader("Cache-Control", "no-store");
    res.json({ data: { product, variants: variants.rows, media: media.rows } });
  });

  router.get("/products", async (req, res) => {
    await requireAdminRole(db, config, req.header("authorization"), [...roles]);
    const filters = z.object({
      page: z.coerce.number().int().min(1).max(1000).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
      status: z.enum(["draft","published","archived"]).optional(),
      search: z.string().trim().min(1).max(120).optional(),
    }).strict().safeParse(req.query);
    if (!filters.success) throw badRequest("Product filters are invalid.");
    const {page,limit,status,search} = filters.data;
    const where = "FROM products p WHERE p.deleted_at IS NULL AND ($1::publication_status IS NULL OR p.status=$1::publication_status) " +
      "AND ($2::TEXT IS NULL OR p.slug ILIKE ('%'||$2||'%') OR p.name_en ILIKE ('%'||$2||'%') OR COALESCE(p.name_bn,'') ILIKE ('%'||$2||'%'))";
    const [rows,count] = await Promise.all([
      db.query(
        "SELECT p.id,p.category_id,p.slug,p.name_en,p.name_bn,p.status::TEXT AS status,p.updated_at, " +
        "(SELECT COUNT(*)::INT FROM product_variants v WHERE v.product_id=p.id AND v.is_active=TRUE) AS active_variants, " +
        "(SELECT MIN(v.price_paisa)::TEXT FROM product_variants v WHERE v.product_id=p.id AND v.is_active=TRUE) AS minimum_price_paisa, " +
        "(SELECT m.url FROM product_media m WHERE m.product_id=p.id AND m.is_active=TRUE AND m.is_primary=TRUE AND m.asset_kind='image' LIMIT 1) AS primary_image_url " +
        where + " ORDER BY p.updated_at DESC,p.id DESC LIMIT $3 OFFSET $4",
        [status ?? null,search ?? null,limit,(page-1)*limit],
      ),
      db.query<{total:number}&QueryResultRow>("SELECT COUNT(*)::INT AS total "+where,[status ?? null,search ?? null]),
    ]);
    const total=count.rows[0]?.total ?? 0;
    res.setHeader("Cache-Control","no-store");
    res.json({data:{products:rows.rows,pagination:{page,limit,total,pages:Math.ceil(total/limit)} }});
  });

  router.post("/products", async (req,res) => {
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const input=parse(productCreate,req.body,"product");
    try{
      const product=await transaction(db,async(client)=>{
        if(input.categoryId){
          const c=await client.query("SELECT id FROM categories WHERE id=$1 AND is_active=TRUE",[input.categoryId]);
          if(!c.rows[0]) throw new ApiError(400,"CATEGORY_NOT_AVAILABLE","Choose an active category.");
        }
        const result=await client.query(
          "INSERT INTO products (category_id,slug,name_en,name_bn,short_description_en,short_description_bn,description_en,description_bn,fragrance_family,concentration,gender,manufacturer,model_3d_url,tags) " +
          "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id,slug,name_en,name_bn,status::TEXT AS status",
          [input.categoryId ?? null,input.slug,input.nameEn,input.nameBn ?? null,input.shortDescriptionEn ?? null,input.shortDescriptionBn ?? null,
          input.descriptionEn ?? null,input.descriptionBn ?? null,input.fragranceFamily ?? null,input.concentration ?? null,input.gender ?? null,
          input.manufacturer ?? null,input.model3dUrl ?? null,input.tags ?? []],
        );
        const row=result.rows[0];
        if(!row) throw new Error("Product insert did not return a row.");
        await audit(client,actor.admin.id,"product_created","product",row.id,{slug:input.slug});
        return row;
      });
      res.status(201).json({data:{product}});
    }catch(error){
      if(unique(error)) throw new ApiError(409,"PRODUCT_SLUG_ALREADY_EXISTS","A product with this slug already exists.");
      throw error;
    }
  });

  router.patch("/products/:productId", async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const id=uuid(req.params.productId,"product ID");
    const input=parse(productPatch,req.body,"product update");
    if(Object.keys(input).length===0) throw badRequest("Provide a product field to update.");
    try{
      const product=await transaction(db,async(client)=>{
        const selected=await client.query<{
          id:string;category_id:string|null;slug:string;name_en:string;name_bn:string|null;
          short_description_en:string|null;short_description_bn:string|null;description_en:string|null;description_bn:string|null;
          fragrance_family:string|null;concentration:string|null;gender:string|null;manufacturer:string|null;model_3d_url:string|null;
          tags:string[];status:string;deleted_at:Date|null;
        }&QueryResultRow>(
          "SELECT id,category_id,slug,name_en,name_bn,short_description_en,short_description_bn,description_en,description_bn,"+
          "fragrance_family,concentration,gender,manufacturer,model_3d_url,tags,status::TEXT AS status,deleted_at FROM products WHERE id=$1 FOR UPDATE",[id]);
        const c=selected.rows[0];
        if(!c||c.deleted_at) throw new ApiError(404,"PRODUCT_NOT_FOUND","The product was not found.");
        const n={
          categoryId:input.categoryId===undefined?c.category_id:input.categoryId,
          slug:input.slug===undefined?c.slug:input.slug,
          nameEn:input.nameEn===undefined?c.name_en:input.nameEn,
          nameBn:input.nameBn===undefined?c.name_bn:input.nameBn,
          shortDescriptionEn:input.shortDescriptionEn===undefined?c.short_description_en:input.shortDescriptionEn,
          shortDescriptionBn:input.shortDescriptionBn===undefined?c.short_description_bn:input.shortDescriptionBn,
          descriptionEn:input.descriptionEn===undefined?c.description_en:input.descriptionEn,
          descriptionBn:input.descriptionBn===undefined?c.description_bn:input.descriptionBn,
          fragranceFamily:input.fragranceFamily===undefined?c.fragrance_family:input.fragranceFamily,
          concentration:input.concentration===undefined?c.concentration:input.concentration,
          gender:input.gender===undefined?c.gender:input.gender,
          manufacturer:input.manufacturer===undefined?c.manufacturer:input.manufacturer,
          model3dUrl:input.model3dUrl===undefined?c.model_3d_url:input.model3dUrl,
          tags:input.tags===undefined?c.tags:input.tags,
          status:input.status===undefined?c.status:input.status,
        };
        if(n.status==="published") await requirePublishable(client,id,n);
        if(n.categoryId){
          const cat=await client.query("SELECT id FROM categories WHERE id=$1 AND is_active=TRUE",[n.categoryId]);
          if(!cat.rows[0]) throw new ApiError(400,"CATEGORY_NOT_AVAILABLE","Choose an active category.");
        }
        const updated=await client.query(
          "UPDATE products SET category_id=$1,slug=$2,name_en=$3,name_bn=$4,short_description_en=$5,short_description_bn=$6,"+
          "description_en=$7,description_bn=$8,fragrance_family=$9,concentration=$10,gender=$11,manufacturer=$12,model_3d_url=$13,"+
          "tags=$14,status=$15::publication_status,published_at=CASE WHEN $15='published' THEN COALESCE(published_at,NOW()) ELSE NULL END,"+
          "deleted_at=NULL,updated_at=NOW() WHERE id=$16 RETURNING id,slug,name_en,name_bn,status::TEXT AS status,published_at,updated_at",
          [n.categoryId,n.slug,n.nameEn,n.nameBn,n.shortDescriptionEn,n.shortDescriptionBn,n.descriptionEn,n.descriptionBn,n.fragranceFamily,
          n.concentration,n.gender,n.manufacturer,n.model3dUrl,n.tags,n.status,id]);
        const row=updated.rows[0];
        if(!row) throw new Error("Product update did not return a row.");
        await audit(client,actor.admin.id,"product_updated","product",id,{before:{slug:c.slug,status:c.status},after:{slug:n.slug,status:n.status}});
        return row;
      });
      res.json({data:{product}});
    }catch(error){
      if(unique(error)) throw new ApiError(409,"PRODUCT_SLUG_ALREADY_EXISTS","A product with this slug already exists.");
      throw error;
    }
  });

  router.delete("/products/:productId", async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const id=uuid(req.params.productId,"product ID");
    const product=await transaction(db,async(client)=>{
      const selected=await client.query<{id:string;status:string}&QueryResultRow>(
        "SELECT id,status::TEXT AS status FROM products WHERE id=$1 FOR UPDATE",[id]);
      const current=selected.rows[0];
      if(!current) throw new ApiError(404,"PRODUCT_NOT_FOUND","The product was not found.");
      const reserved=await client.query<{total:number}&QueryResultRow>(
        "SELECT COALESCE(SUM(stock_reserved),0)::INT AS total FROM product_variants WHERE product_id=$1",[id]);
      if((reserved.rows[0]?.total ?? 0)>0) throw new ApiError(409,"PRODUCT_HAS_RESERVED_STOCK","A product with reserved units cannot be archived.");
      await client.query("UPDATE products SET status='archived',deleted_at=NOW(),updated_at=NOW() WHERE id=$1",[id]);
      await audit(client,actor.admin.id,"product_archived","product",id,{previousStatus:current.status});
      return {id,status:"archived"};
    });
    res.json({data:{product}});
  });

  router.post("/products/:productId/variants", async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const productId=uuid(req.params.productId,"product ID");
    const input=parse(variantCreate,req.body,"variant");
    try{
      const variant=await transaction(db,async(client)=>{
        const product=await client.query("SELECT id FROM products WHERE id=$1 AND deleted_at IS NULL AND status<>'archived' FOR UPDATE",[productId]);
        if(!product.rows[0]) throw new ApiError(404,"PRODUCT_NOT_FOUND","The product was not found.");
        const count=await client.query<{total:number}&QueryResultRow>(
          "SELECT COUNT(*)::INT AS total FROM product_variants WHERE product_id=$1 AND is_active=TRUE",[productId]);
        const makeDefault=input.isDefault ?? (count.rows[0]?.total===0);
        if(makeDefault) await client.query("UPDATE product_variants SET is_default=FALSE WHERE product_id=$1",[productId]);
        const created=await client.query(
          "INSERT INTO product_variants (product_id,sku,size_ml,price_paisa,compare_at_price_paisa,is_default,position) "+
          "VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,product_id,sku,size_ml::TEXT AS size_ml,price_paisa::TEXT AS price_paisa,"+
          "compare_at_price_paisa::TEXT AS compare_at_price_paisa,stock_on_hand,stock_reserved,is_default,is_active",
          [productId,input.sku,input.sizeMl ?? null,input.pricePaisa,input.compareAtPricePaisa ?? null,makeDefault,input.position ?? 0]);
        const row=created.rows[0];
        if(!row) throw new Error("Variant insert did not return a row.");
        await audit(client,actor.admin.id,"product_variant_created","product_variant",row.id,{productId,sku:input.sku,pricePaisa:input.pricePaisa});
        return row;
      });
      res.status(201).json({data:{variant}});
    }catch(error){
      if(unique(error)) throw new ApiError(409,"PRODUCT_VARIANT_SKU_ALREADY_EXISTS","A variant with this SKU already exists.");
      throw error;
    }
  });

  router.patch("/products/:productId/variants/:variantId", async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const productId=uuid(req.params.productId,"product ID"),variantId=uuid(req.params.variantId,"variant ID");
    const input=parse(variantPatch,req.body,"variant update");
    if(Object.keys(input).length===0) throw badRequest("Provide a variant field to update.");
    const variant=await transaction(db,async(client)=>{
      const currentResult=await client.query<{
        id:string;price_paisa:string;compare_at_price_paisa:string|null;stock_reserved:number;is_default:boolean;is_active:boolean;position:number;
      }&QueryResultRow>("SELECT id,price_paisa::TEXT AS price_paisa,compare_at_price_paisa::TEXT AS compare_at_price_paisa,stock_reserved,is_default,is_active,position "+
      "FROM product_variants WHERE id=$1 AND product_id=$2 FOR UPDATE",[variantId,productId]);
      const current=currentResult.rows[0];
      if(!current) throw new ApiError(404,"PRODUCT_VARIANT_NOT_FOUND","The product variant was not found.");
      const nextActive=input.isActive===undefined?current.is_active:input.isActive;
      const nextDefault=input.isDefault===undefined?current.is_default:input.isDefault;
      if(!nextActive&&nextDefault) throw new ApiError(400,"INACTIVE_VARIANT_CANNOT_BE_DEFAULT","An inactive variant cannot be default.");
      if(!nextActive&&current.stock_reserved>0) throw new ApiError(409,"VARIANT_HAS_RESERVED_STOCK","A variant with reserved stock cannot be deactivated.");
      const price=input.pricePaisa ?? Number(current.price_paisa);
      const compare=input.compareAtPricePaisa===undefined?current.compare_at_price_paisa:input.compareAtPricePaisa;
      if(compare!==null&&compare!==undefined&&Number(compare)<price) throw new ApiError(400,"COMPARE_PRICE_INVALID","Compare-at price must be greater than or equal to selling price.");
      const p=await client.query<{status:string}&QueryResultRow>("SELECT status::TEXT AS status FROM products WHERE id=$1 FOR UPDATE",[productId]);
      if(!nextActive&&p.rows[0]?.status==="published"){
        const count=await client.query<{total:number}&QueryResultRow>("SELECT COUNT(*)::INT AS total FROM product_variants WHERE product_id=$1 AND is_active=TRUE",[productId]);
        if((count.rows[0]?.total??0)<=1) throw new ApiError(409,"PUBLISHED_PRODUCT_REQUIRES_VARIANT","A published product must keep at least one active variant.");
      }
      if(nextDefault) await client.query("UPDATE product_variants SET is_default=FALSE WHERE product_id=$1 AND id<>$2",[productId,variantId]);
      const updated=await client.query(
        "UPDATE product_variants SET price_paisa=$1,compare_at_price_paisa=$2,is_default=$3,is_active=$4,position=$5,updated_at=NOW() "+
        "WHERE id=$6 RETURNING id,sku,price_paisa::TEXT AS price_paisa,compare_at_price_paisa::TEXT AS compare_at_price_paisa,"+
        "stock_on_hand,stock_reserved,is_default,is_active,position",
        [price,compare,nextDefault,nextActive,input.position ?? current.position,variantId]);
      const row=updated.rows[0];
      if(!row) throw new Error("Variant update did not return a row.");
      if(!nextDefault&&current.is_default){
        const replacement=await client.query<{id:string}&QueryResultRow>(
          "SELECT id FROM product_variants WHERE product_id=$1 AND is_active=TRUE AND id<>$2 ORDER BY position,id LIMIT 1",[productId,variantId]);
        if(replacement.rows[0]) await client.query("UPDATE product_variants SET is_default=TRUE WHERE id=$1",[replacement.rows[0].id]);
      }
      await audit(client,actor.admin.id,"product_variant_updated","product_variant",variantId,{before:current,after:row});
      return row;
    });
    res.json({data:{variant}});
  });

  router.post("/products/:productId/media", async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const productId=uuid(req.params.productId,"product ID"),input=parse(mediaCreate,req.body,"product media");
    const media=await transaction(db,async(client)=>{
      const product=await client.query("SELECT id FROM products WHERE id=$1 AND deleted_at IS NULL AND status<>'archived' FOR UPDATE",[productId]);
      if(!product.rows[0]) throw new ApiError(404,"PRODUCT_NOT_FOUND","The product was not found.");
      if(input.assetKind==="image"&&input.isPrimary){
        await client.query("UPDATE product_media SET is_primary=FALSE WHERE product_id=$1 AND asset_kind='image' AND is_active=TRUE",[productId]);
      }
      const created=await client.query(
        "INSERT INTO product_media (product_id,asset_kind,url,alt_text_en,alt_text_bn,mime_type,is_primary,position) "+
        "VALUES ($1,$2::media_asset_kind,$3,$4,$5,$6,$7,$8) RETURNING id,asset_kind::TEXT AS asset_kind,url,alt_text_en,alt_text_bn,is_primary,is_active",
        [productId,input.assetKind,input.url,input.altTextEn ?? null,input.altTextBn ?? null,input.mimeType ?? null,
        input.assetKind==="image"?(input.isPrimary??false):false,input.position??0]);
      const row=created.rows[0];
      if(!row) throw new Error("Media insert did not return a row.");
      if(input.assetKind==="model_3d") await client.query("UPDATE products SET model_3d_url=$1,updated_at=NOW() WHERE id=$2",[input.url,productId]);
      await audit(client,actor.admin.id,"product_media_created","product_media",row.id,{productId,assetKind:input.assetKind,url:input.url});
      return row;
    });
    res.status(201).json({data:{media}});
  });

  router.delete("/products/:productId/media/:mediaId", async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const productId=uuid(req.params.productId,"product ID"),mediaId=uuid(req.params.mediaId,"media ID");
    const media=await transaction(db,async(client)=>{
      const result=await client.query<{id:string;asset_kind:string;is_primary:boolean;url:string}&QueryResultRow>(
        "SELECT id,asset_kind::TEXT AS asset_kind,is_primary,url FROM product_media WHERE id=$1 AND product_id=$2 AND is_active=TRUE FOR UPDATE",[mediaId,productId]);
      const current=result.rows[0];
      if(!current) throw new ApiError(404,"PRODUCT_MEDIA_NOT_FOUND","Active product media not found.");
      const p=await client.query<{status:string}&QueryResultRow>("SELECT status::TEXT AS status FROM products WHERE id=$1 FOR UPDATE",[productId]);
      if(current.asset_kind==="image"&&current.is_primary&&p.rows[0]?.status==="published"){
        throw new ApiError(409,"PUBLISHED_PRODUCT_REQUIRES_PRIMARY_IMAGE","Set a replacement primary image or unpublish the product first.");
      }
      await client.query("UPDATE product_media SET is_active=FALSE,is_primary=FALSE WHERE id=$1",[mediaId]);
      if(current.asset_kind==="model_3d") await client.query("UPDATE products SET model_3d_url=NULL WHERE id=$1 AND model_3d_url=$2",[productId,current.url]);
      await audit(client,actor.admin.id,"product_media_deactivated","product_media",mediaId,{productId,url:current.url});
      return {id:mediaId,isActive:false};
    });
    res.json({data:{media}});
  });

  router.put(
    "/products/:productId/media/upload",
    raw({ type: "image/*", limit: config.MEDIA_UPLOAD_MAX_BYTES }),
    async (req, res) => {
      const actor = await requireAdminRole(db, config, req.header("authorization"), [...roles]);
      if (!mediaStorage || !config.MEDIA_STORAGE_BUCKET || !config.MEDIA_PUBLIC_BASE_URL) {
        throw new ApiError(503, "MEDIA_STORAGE_NOT_CONFIGURED", "Image uploads are unavailable until the Owner configures S3-compatible media storage.");
      }
      const productId = uuid(req.params.productId, "product ID");
      const bytes = req.body;
      if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw badRequest("Upload a non-empty JPEG, PNG, WebP or AVIF image.");
      if (bytes.length > config.MEDIA_UPLOAD_MAX_BYTES) throw new ApiError(413, "MEDIA_FILE_TOO_LARGE", "The image exceeds the configured upload limit.");
      const contentType = (req.header("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
      const extension = detectImageExtension(contentType, bytes);
      if (!extension) throw new ApiError(415, "MEDIA_TYPE_NOT_SUPPORTED", "The uploaded bytes must match JPEG, PNG, WebP or AVIF image content.");
      const encodedBanglaAlt = req.header("x-image-alt-bn");
      let banglaAlt: string | null = null;
      if (encodedBanglaAlt) {
        try {
          banglaAlt = decodeURIComponent(encodedBanglaAlt);
        } catch {
          throw badRequest("The X-Image-Alt-Bn header must be percent-encoded UTF-8 text.");
        }
      }
      const alt = z.object({
        english: z.string().trim().min(4).max(300),
        bangla: z.string().trim().max(300).nullable().optional(),
      }).strict().safeParse({ english: req.header("x-image-alt-en"), bangla: banglaAlt });
      if (!alt.success) throw badRequest("Provide image alt text in the X-Image-Alt-En header (4–300 characters).", {
        fields: alt.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
      });

      const objectKey = "products/" + productId + "/" + randomUUID() + "." + extension;
      const publicBase = config.MEDIA_PUBLIC_BASE_URL.endsWith("/") ? config.MEDIA_PUBLIC_BASE_URL : config.MEDIA_PUBLIC_BASE_URL + "/";
      const publicUrl = new URL(objectKey.split("/").map(encodeURIComponent).join("/"), publicBase).toString();
      let objectUploaded = false;
      try {
        const media = await transaction(db, async (client) => {
          const product = await client.query(
            "SELECT id FROM products WHERE id=$1 AND deleted_at IS NULL AND status<>'archived' FOR UPDATE", [productId]);
          if (!product.rows[0]) throw new ApiError(404, "PRODUCT_NOT_FOUND", "The product was not found.");
          await mediaStorage.putObject({ key: objectKey, body: bytes, contentType });
          objectUploaded = true;
          await client.query("UPDATE product_media SET is_primary=FALSE WHERE product_id=$1 AND asset_kind='image' AND is_active=TRUE", [productId]);
          const inserted = await client.query(
            "INSERT INTO product_media (product_id,asset_kind,url,alt_text_en,alt_text_bn,mime_type,is_primary,position) " +
            "VALUES ($1,'image',$2,$3,$4,$5,TRUE,0) " +
            "RETURNING id,asset_kind::TEXT AS asset_kind,url,alt_text_en,alt_text_bn,mime_type,is_primary,is_active,position",
            [productId, publicUrl, alt.data.english, alt.data.bangla ?? null, contentType]);
          const mediaRow = inserted.rows[0];
          if (!mediaRow) throw new Error("Uploaded product media was not registered.");
          await audit(client, actor.admin.id, "product_media_uploaded", "product_media", mediaRow.id, {
            productId, objectKey, contentType, sizeBytes: bytes.length,
          });
          return mediaRow;
        });
        res.status(201).json({ data: { media } });
      } catch (error) {
        if (objectUploaded) await mediaStorage.deleteObject(objectKey).catch(() => undefined);
        throw error;
      }
    },
  );

  return router;
}

export function createAdminInventoryRouter(db: DB, config: AppConfig): Router {
  const router=Router();
  const filterSchema=z.object({
    page:z.coerce.number().int().min(1).max(1000).default(1),
    limit:z.coerce.number().int().min(1).max(100).default(25),
    search:z.string().trim().min(1).max(120).optional(),
    lowStockAt:z.coerce.number().int().min(0).max(100000).optional(),
  }).strict();
  const adjustmentSchema=z.object({
    variantId:z.string().uuid(),
    quantityDelta:z.number().int().min(-100000).max(100000).refine((value)=>value!==0),
    reason:z.enum(["received","returned","adjusted"]),
    note:z.string().trim().min(5).max(300),
  }).strict().superRefine((value,context)=>{
    if(value.reason!=="adjusted"&&value.quantityDelta<=0){
      context.addIssue({code:"custom",path:["quantityDelta"],message:"Receipts and returns must add positive units."});
    }
  });

  router.get("/",async(req,res)=>{
    await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const parsed=filterSchema.safeParse(req.query);
    if(!parsed.success) throw badRequest("Inventory filters are invalid.");
    const {page,limit,search,lowStockAt}=parsed.data;
    const where="FROM product_variants v JOIN products p ON p.id=v.product_id "+
      "WHERE p.deleted_at IS NULL AND p.status<>'archived' AND v.is_active=TRUE "+
      "AND ($1::TEXT IS NULL OR v.sku ILIKE ('%'||$1||'%') OR p.name_en ILIKE ('%'||$1||'%')) "+
      "AND ($2::INT IS NULL OR (v.stock_on_hand-v.stock_reserved)<=$2)";
    const [items,count]=await Promise.all([
      db.query("SELECT v.id AS variant_id,v.product_id,p.slug AS product_slug,p.name_en AS product_name,v.sku,"+
        "v.size_ml::TEXT AS size_ml,v.price_paisa::TEXT AS price_paisa,v.stock_on_hand,v.stock_reserved,"+
        "(v.stock_on_hand-v.stock_reserved) AS available_stock "+where+
        " ORDER BY available_stock,p.name_en,v.sku LIMIT $3 OFFSET $4",
        [search??null,lowStockAt??null,limit,(page-1)*limit]),
      db.query<{total:number}&QueryResultRow>("SELECT COUNT(*)::INT AS total "+where,[search??null,lowStockAt??null]),
    ]);
    const total=count.rows[0]?.total??0;
    res.setHeader("Cache-Control","no-store");
    res.json({data:{items:items.rows,pagination:{page,limit,total,pages:Math.ceil(total/limit)}}});
  });

  router.post("/adjustments",async(req,res)=>{
    const actor=await requireAdminRole(db,config,req.header("authorization"),[...roles]);
    const input=parse(adjustmentSchema,req.body,"inventory adjustment");
    const adjustment=await transaction(db,async(client)=>{
      const selected=await client.query<{
        id:string;sku:string;stock_on_hand:number;stock_reserved:number;
      }&QueryResultRow>("SELECT id,sku,stock_on_hand,stock_reserved FROM product_variants WHERE id=$1 FOR UPDATE",[input.variantId]);
      const current=selected.rows[0];
      if(!current) throw new ApiError(404,"PRODUCT_VARIANT_NOT_FOUND","The variant was not found.");
      const next=current.stock_on_hand+input.quantityDelta;
      if(!Number.isSafeInteger(next)||next<current.stock_reserved||next<0||next>2147483647){
        throw new ApiError(409,"INVENTORY_RESERVATION_CONFLICT","The adjustment cannot reduce stock below reserved units or exceed the stock column limit.");
      }
      await client.query("UPDATE product_variants SET stock_on_hand=$1,updated_at=NOW() WHERE id=$2",[next,input.variantId]);
      await client.query("INSERT INTO inventory_movements (product_variant_id,movement_type,quantity_delta,reference_type,note,created_by_admin_id) "+
        "VALUES ($1,$2,$3,'admin_adjustment',$4,$5)",[input.variantId,input.reason,input.quantityDelta,input.note,actor.admin.id]);
      await audit(client,actor.admin.id,"inventory_adjusted","product_variant",input.variantId,{
        sku:current.sku,before:current.stock_on_hand,delta:input.quantityDelta,after:next,reserved:current.stock_reserved,reason:input.reason,note:input.note,
      });
      return {variantId:input.variantId,sku:current.sku,stockOnHand:next,stockReserved:current.stock_reserved,availableStock:next-current.stock_reserved};
    });
    res.status(201).json({data:{adjustment}});
  });
  return router;
}
