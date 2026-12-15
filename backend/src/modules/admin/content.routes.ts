import { Router } from "express";
import { z } from "zod";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import type { AppConfig } from "../../config/env.js";
import { ApiError, badRequest } from "../../http/errors.js";
import { requireAdminRole } from "../admin/admin.service.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;
const roles = ["owner", "manager"] as const;
const slugSchema = z.string().trim().min(2).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const httpsUrl = z.string().url().refine((value) => value.startsWith("https://"), {
  message: "URLs must use HTTPS.",
});

const contentBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), level: z.union([z.literal(2), z.literal(3)]), text: z.string().trim().min(1).max(300) }).strict(),
  z.object({ type: z.literal("paragraph"), text: z.string().trim().min(1).max(5_000) }).strict(),
  z.object({ type: z.literal("image"), url: httpsUrl, altEn: z.string().trim().min(1).max(300), altBn: z.string().trim().max(300).optional() }).strict(),
  z.object({ type: z.literal("link"), url: httpsUrl, labelEn: z.string().trim().min(1).max(120), labelBn: z.string().trim().max(120).optional() }).strict(),
]);

const pageSchema = z.object({
  slug: slugSchema,
  titleEn: z.string().trim().min(2).max(180),
  titleBn: z.string().trim().min(2).max(180),
  excerptEn: z.string().trim().max(500).nullable().optional(),
  excerptBn: z.string().trim().max(500).nullable().optional(),
  contentBlocks: z.array(contentBlockSchema).max(100),
  metaTitleEn: z.string().trim().max(180).nullable().optional(),
  metaTitleBn: z.string().trim().max(180).nullable().optional(),
  metaDescriptionEn: z.string().trim().max(320).nullable().optional(),
  metaDescriptionBn: z.string().trim().max(320).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
}).strict().superRefine((value, context) => {
  if (value.status === "published" && value.contentBlocks.length === 0) {
    context.addIssue({ code: "custom", path: ["contentBlocks"], message: "A published page needs at least one content block." });
  }
});

const pagePatchSchema = z.object({
  slug: slugSchema.optional(),
  titleEn: z.string().trim().min(2).max(180).optional(),
  titleBn: z.string().trim().min(2).max(180).optional(),
  excerptEn: z.string().trim().max(500).nullable().optional(),
  excerptBn: z.string().trim().max(500).nullable().optional(),
  contentBlocks: z.array(contentBlockSchema).max(100).optional(),
  metaTitleEn: z.string().trim().max(180).nullable().optional(),
  metaTitleBn: z.string().trim().max(180).nullable().optional(),
  metaDescriptionEn: z.string().trim().max(320).nullable().optional(),
  metaDescriptionBn: z.string().trim().max(320).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
}).strict();
const pageListSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["draft", "published", "archived"]).optional(),
  search: z.string().trim().min(1).max(160).optional(),
}).strict();

const bannerSchema = z.object({
  titleEn: z.string().trim().min(2).max(180),
  titleBn: z.string().trim().min(2).max(180),
  subtitleEn: z.string().trim().max(300).nullable().optional(),
  subtitleBn: z.string().trim().max(300).nullable().optional(),
  imageUrl: httpsUrl,
  imageAltEn: z.string().trim().min(1).max(300),
  imageAltBn: z.string().trim().max(300).nullable().optional(),
  targetUrl: httpsUrl.nullable().optional(),
  position: z.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(false),
  startsAt: z.string().datetime({ offset: true }).nullable().optional(),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict().superRefine((value, context) => {
  if (value.startsAt && value.endsAt && Date.parse(value.endsAt) <= Date.parse(value.startsAt)) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: "Banner end time must be later than its start time." });
  }
});

const bannerPatchSchema = z.object({
  titleEn: z.string().trim().min(2).max(180).optional(),
  titleBn: z.string().trim().min(2).max(180).optional(),
  subtitleEn: z.string().trim().max(300).nullable().optional(),
  subtitleBn: z.string().trim().max(300).nullable().optional(),
  imageUrl: httpsUrl.optional(),
  imageAltEn: z.string().trim().min(1).max(300).optional(),
  imageAltBn: z.string().trim().max(300).nullable().optional(),
  targetUrl: httpsUrl.nullable().optional(),
  position: z.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.string().datetime({ offset: true }).nullable().optional(),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict();
const bannerListSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  isActive: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
}).strict();

type PageRow = QueryResultRow & {
  id: string; slug: string; titleEn: string; titleBn: string;
  excerptEn: string | null; excerptBn: string | null; contentBlocks: unknown;
  metaTitleEn: string | null; metaTitleBn: string | null;
  metaDescriptionEn: string | null; metaDescriptionBn: string | null;
  status: "draft" | "published" | "archived"; publishedAt: Date | null;
  createdAt: Date; updatedAt: Date;
};

type BannerRow = QueryResultRow & {
  id: string; titleEn: string; titleBn: string; subtitleEn: string | null; subtitleBn: string | null;
  imageUrl: string; imageAltEn: string; imageAltBn: string | null; targetUrl: string | null;
  position: number; isActive: boolean; startsAt: Date | null; endsAt: Date | null;
  createdAt: Date; updatedAt: Date;
};

const pageColumns = "id, slug, title_en AS \"titleEn\", title_bn AS \"titleBn\", " +
  "excerpt_en AS \"excerptEn\", excerpt_bn AS \"excerptBn\", content_blocks AS \"contentBlocks\", " +
  "meta_title_en AS \"metaTitleEn\", meta_title_bn AS \"metaTitleBn\", " +
  "meta_description_en AS \"metaDescriptionEn\", meta_description_bn AS \"metaDescriptionBn\", " +
  "status::TEXT AS status, published_at AS \"publishedAt\", created_at AS \"createdAt\", updated_at AS \"updatedAt\"";

const bannerColumns = "id, title_en AS \"titleEn\", title_bn AS \"titleBn\", " +
  "subtitle_en AS \"subtitleEn\", subtitle_bn AS \"subtitleBn\", image_url AS \"imageUrl\", " +
  "image_alt_en AS \"imageAltEn\", image_alt_bn AS \"imageAltBn\", target_url AS \"targetUrl\", " +
  "position, is_active AS \"isActive\", starts_at AS \"startsAt\", ends_at AS \"endsAt\", " +
  "created_at AS \"createdAt\", updated_at AS \"updatedAt\"";

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw badRequest("The " + label + " is invalid.", {
      fields: result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    });
  }
  return result.data;
}
function uuid(value: string | undefined, label: string): string {
  const result = z.string().uuid().safeParse(value);
  if (!result.success) throw badRequest("The " + label + " is invalid.");
  return result.data;
}
function unique(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}
async function transaction<T>(database: Database, callback: (client: Transaction) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    try { const result = await callback(client); await client.query("COMMIT"); return result; }
    catch (error) { await client.query("ROLLBACK"); throw error; }
  } finally { client.release(); }
}
async function audit(client: Transaction, adminId: string, action: string, type: string, id: string, changes: unknown) {
  await client.query(
    "INSERT INTO admin_audit_logs (admin_user_id, action, resource_type, resource_id, changes) VALUES ($1,$2,$3,$4,$5::JSONB)",
    [adminId, action, type, id, JSON.stringify(changes)],
  );
}

function pageFromRow(row: PageRow) {
  return {
    id: row.id, slug: row.slug, titleEn: row.titleEn, titleBn: row.titleBn,
    excerptEn: row.excerptEn, excerptBn: row.excerptBn, contentBlocks: row.contentBlocks,
    metaTitleEn: row.metaTitleEn, metaTitleBn: row.metaTitleBn,
    metaDescriptionEn: row.metaDescriptionEn, metaDescriptionBn: row.metaDescriptionBn,
    status: row.status, publishedAt: row.publishedAt, createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}
function bannerFromRow(row: BannerRow) {
  return {
    id: row.id, titleEn: row.titleEn, titleBn: row.titleBn, subtitleEn: row.subtitleEn,
    subtitleBn: row.subtitleBn, imageUrl: row.imageUrl, imageAltEn: row.imageAltEn,
    imageAltBn: row.imageAltBn, targetUrl: row.targetUrl, position: row.position,
    isActive: row.isActive, startsAt: row.startsAt, endsAt: row.endsAt,
    createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}

export function createAdminContentRouter(database: Database, config: AppConfig): Router {
  const router = Router();

  router.get("/pages", async (request, response) => {
    await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(pageListSchema, request.query, "content page query");
    const search = input.search ? "%" + input.search.toLowerCase() + "%" : null;
    const where = "($1::publication_status IS NULL OR status = $1::publication_status) " +
      "AND ($2::TEXT IS NULL OR LOWER(slug) LIKE $2 OR LOWER(title_en) LIKE $2 OR LOWER(title_bn) LIKE $2)";
    const count = await database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total FROM content_pages WHERE " + where,
      [input.status ?? null, search],
    );
    const rows = await database.query<PageRow>(
      "SELECT " + pageColumns + " FROM content_pages WHERE " + where +
      " ORDER BY updated_at DESC, id DESC LIMIT $3 OFFSET $4",
      [input.status ?? null, search, input.limit, (input.page - 1) * input.limit],
    );
    const total = count.rows[0]?.total ?? 0;
    response.setHeader("Cache-Control", "no-store");
    response.json({ data: { pages: rows.rows.map(pageFromRow), pagination: {
      page: input.page, limit: input.limit, total, hasMore: input.page * input.limit < total,
    } } });
  });

  router.post("/pages", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const input = parse(pageSchema, request.body, "content page");
    if (input.status === "published" && !input.titleBn.trim()) throw badRequest("A published page requires a Bangla title.");
    try {
      const page = await transaction(database, async (client) => {
        const created = await client.query<PageRow>(
          "INSERT INTO content_pages (slug,title_en,title_bn,excerpt_en,excerpt_bn,content_blocks,meta_title_en,meta_title_bn," +
          "meta_description_en,meta_description_bn,status,published_at,created_by_admin_id,updated_by_admin_id) " +
          "VALUES ($1,$2,$3,$4,$5,$6::JSONB,$7,$8,$9,$10,$11::publication_status," +
          "CASE WHEN $11='published' THEN NOW() ELSE NULL END,$12,$12) RETURNING " + pageColumns,
          [input.slug,input.titleEn,input.titleBn,input.excerptEn??null,input.excerptBn??null,JSON.stringify(input.contentBlocks),
           input.metaTitleEn??null,input.metaTitleBn??null,input.metaDescriptionEn??null,input.metaDescriptionBn??null,input.status,actor.admin.id],
        );
        const row = created.rows[0];
        if (!row) throw new Error("Content page insert returned no row.");
        await audit(client,actor.admin.id,"content_page_created","content_page",row.id,{after:input});
        return row;
      });
      response.status(201).json({data:{page:pageFromRow(page)}});
    } catch(error) {
      if(unique(error)) throw new ApiError(409,"CONTENT_PAGE_SLUG_EXISTS","A page with this slug already exists.");
      throw error;
    }
  });

  router.patch("/pages/:pageId", async (request, response) => {
    const actor = await requireAdminRole(database, config, request.header("authorization"), [...roles]);
    const id = uuid(request.params.pageId,"content page ID");
    const patch = parse(pagePatchSchema,request.body,"content page update");
    if(Object.keys(patch).length===0) throw badRequest("Provide at least one field to update.");
    try {
      const page = await transaction(database,async(client)=>{
        const selected=await client.query<PageRow>("SELECT "+pageColumns+" FROM content_pages WHERE id=$1 FOR UPDATE",[id]);
        const before=selected.rows[0];
        if(!before) throw new ApiError(404,"CONTENT_PAGE_NOT_FOUND","The content page was not found.");
        const merged={
          slug:patch.slug??before.slug,titleEn:patch.titleEn??before.titleEn,titleBn:patch.titleBn??before.titleBn,
          excerptEn:patch.excerptEn===undefined?before.excerptEn:patch.excerptEn,
          excerptBn:patch.excerptBn===undefined?before.excerptBn:patch.excerptBn,
          contentBlocks:patch.contentBlocks??before.contentBlocks,
          metaTitleEn:patch.metaTitleEn===undefined?before.metaTitleEn:patch.metaTitleEn,
          metaTitleBn:patch.metaTitleBn===undefined?before.metaTitleBn:patch.metaTitleBn,
          metaDescriptionEn:patch.metaDescriptionEn===undefined?before.metaDescriptionEn:patch.metaDescriptionEn,
          metaDescriptionBn:patch.metaDescriptionBn===undefined?before.metaDescriptionBn:patch.metaDescriptionBn,
          status:patch.status??before.status,
        };
        const next=parse(pageSchema,merged,"resulting content page");
        const updated=await client.query<PageRow>(
          "UPDATE content_pages SET slug=$2,title_en=$3,title_bn=$4,excerpt_en=$5,excerpt_bn=$6,content_blocks=$7::JSONB,"+
          "meta_title_en=$8,meta_title_bn=$9,meta_description_en=$10,meta_description_bn=$11,status=$12::publication_status,"+
          "published_at=CASE WHEN $12='published' THEN COALESCE(published_at,NOW()) ELSE NULL END,"+
          "updated_by_admin_id=$13,updated_at=NOW() WHERE id=$1 RETURNING "+pageColumns,
          [id,next.slug,next.titleEn,next.titleBn,next.excerptEn??null,next.excerptBn??null,JSON.stringify(next.contentBlocks),
           next.metaTitleEn??null,next.metaTitleBn??null,next.metaDescriptionEn??null,next.metaDescriptionBn??null,next.status,actor.admin.id],
        );
        const row=updated.rows[0]; if(!row) throw new Error("Content page update returned no row.");
        await audit(client,actor.admin.id,"content_page_updated","content_page",id,{before:pageFromRow(before),after:next});
        return row;
      });
      response.json({data:{page:pageFromRow(page)}});
    } catch(error) {
      if(unique(error)) throw new ApiError(409,"CONTENT_PAGE_SLUG_EXISTS","A page with this slug already exists.");
      throw error;
    }
  });

  router.get("/banners",async(request,response)=>{
    await requireAdminRole(database,config,request.header("authorization"),[...roles]);
    const input=parse(bannerListSchema,request.query,"banner query");
    const where="($1::BOOLEAN IS NULL OR is_active=$1)";
    const count=await database.query<{total:number}&QueryResultRow>("SELECT COUNT(*)::INT AS total FROM homepage_banners WHERE "+where,[input.isActive??null]);
    const rows=await database.query<BannerRow>("SELECT "+bannerColumns+" FROM homepage_banners WHERE "+where+
      " ORDER BY position ASC,created_at DESC,id DESC LIMIT $2 OFFSET $3",[input.isActive??null,input.limit,(input.page-1)*input.limit]);
    const total=count.rows[0]?.total??0;
    response.setHeader("Cache-Control","no-store");
    response.json({data:{banners:rows.rows.map(bannerFromRow),pagination:{page:input.page,limit:input.limit,total,hasMore:input.page*input.limit<total}}});
  });

  router.post("/banners",async(request,response)=>{
    const actor=await requireAdminRole(database,config,request.header("authorization"),[...roles]);
    const input=parse(bannerSchema,request.body,"homepage banner");
    const created=await transaction(database,async(client)=>{
      const rows=await client.query<BannerRow>(
        "INSERT INTO homepage_banners (title_en,title_bn,subtitle_en,subtitle_bn,image_url,image_alt_en,image_alt_bn,target_url,"+
        "position,is_active,starts_at,ends_at,created_by_admin_id,updated_by_admin_id) "+
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13) RETURNING "+bannerColumns,
        [input.titleEn,input.titleBn,input.subtitleEn??null,input.subtitleBn??null,input.imageUrl,input.imageAltEn,input.imageAltBn??null,
         input.targetUrl??null,input.position,input.isActive,input.startsAt??null,input.endsAt??null,actor.admin.id]);
      const row=rows.rows[0]; if(!row) throw new Error("Banner insert returned no row.");
      await audit(client,actor.admin.id,"homepage_banner_created","homepage_banner",row.id,{after:input});
      return row;
    });
    response.status(201).json({data:{banner:bannerFromRow(created)}});
  });

  router.patch("/banners/:bannerId",async(request,response)=>{
    const actor=await requireAdminRole(database,config,request.header("authorization"),[...roles]);
    const id=uuid(request.params.bannerId,"banner ID");
    const patch=parse(bannerPatchSchema,request.body,"banner update");
    if(Object.keys(patch).length===0) throw badRequest("Provide at least one field to update.");
    const updated=await transaction(database,async(client)=>{
      const selected=await client.query<BannerRow>("SELECT "+bannerColumns+" FROM homepage_banners WHERE id=$1 FOR UPDATE",[id]);
      const before=selected.rows[0];
      if(!before) throw new ApiError(404,"HOMEPAGE_BANNER_NOT_FOUND","The homepage banner was not found.");
      const merged={
        titleEn:patch.titleEn??before.titleEn,titleBn:patch.titleBn??before.titleBn,
        subtitleEn:patch.subtitleEn===undefined?before.subtitleEn:patch.subtitleEn,
        subtitleBn:patch.subtitleBn===undefined?before.subtitleBn:patch.subtitleBn,
        imageUrl:patch.imageUrl??before.imageUrl,imageAltEn:patch.imageAltEn??before.imageAltEn,
        imageAltBn:patch.imageAltBn===undefined?before.imageAltBn:patch.imageAltBn,
        targetUrl:patch.targetUrl===undefined?before.targetUrl:patch.targetUrl,
        position:patch.position??before.position,isActive:patch.isActive??before.isActive,
        startsAt:patch.startsAt===undefined?(before.startsAt?.toISOString()??null):patch.startsAt,
        endsAt:patch.endsAt===undefined?(before.endsAt?.toISOString()??null):patch.endsAt,
      };
      const next=parse(bannerSchema,merged,"resulting homepage banner");
      const rows=await client.query<BannerRow>(
        "UPDATE homepage_banners SET title_en=$2,title_bn=$3,subtitle_en=$4,subtitle_bn=$5,image_url=$6,image_alt_en=$7,"+
        "image_alt_bn=$8,target_url=$9,position=$10,is_active=$11,starts_at=$12,ends_at=$13,updated_by_admin_id=$14,updated_at=NOW() "+
        "WHERE id=$1 RETURNING "+bannerColumns,
        [id,next.titleEn,next.titleBn,next.subtitleEn??null,next.subtitleBn??null,next.imageUrl,next.imageAltEn,next.imageAltBn??null,
         next.targetUrl??null,next.position,next.isActive,next.startsAt??null,next.endsAt??null,actor.admin.id]);
      const row=rows.rows[0];if(!row)throw new Error("Banner update returned no row.");
      await audit(client,actor.admin.id,"homepage_banner_updated","homepage_banner",id,{before:bannerFromRow(before),after:next});
      return row;
    });
    response.json({data:{banner:bannerFromRow(updated)}});
  });

  return router;
}

export function createPublicContentRouter(database: Pick<Pool,"query">):Router {
  const router=Router();
  router.get("/pages/:slug",async(request,response)=>{
    const slug=slugSchema.safeParse(request.params.slug);
    if(!slug.success)throw badRequest("The content page slug is invalid.");
    const rows=await database.query(
      "SELECT slug,title_en AS \"titleEn\",title_bn AS \"titleBn\",excerpt_en AS \"excerptEn\",excerpt_bn AS \"excerptBn\","+
      "content_blocks AS \"contentBlocks\",meta_title_en AS \"metaTitleEn\",meta_title_bn AS \"metaTitleBn\","+
      "meta_description_en AS \"metaDescriptionEn\",meta_description_bn AS \"metaDescriptionBn\",published_at AS \"publishedAt\" "+
      "FROM content_pages WHERE slug=$1 AND status='published' LIMIT 1",[slug.data]);
    if(!rows.rows[0])throw new ApiError(404,"CONTENT_PAGE_NOT_FOUND","The published content page was not found.");
    response.setHeader("Cache-Control","public, max-age=60, stale-while-revalidate=300");
    response.json({data:{page:rows.rows[0]}});
  });
  router.get("/banners",async(_request,response)=>{
    const rows=await database.query(
      "SELECT id,title_en AS \"titleEn\",title_bn AS \"titleBn\",subtitle_en AS \"subtitleEn\",subtitle_bn AS \"subtitleBn\","+
      "image_url AS \"imageUrl\",image_alt_en AS \"imageAltEn\",image_alt_bn AS \"imageAltBn\",target_url AS \"targetUrl\",position "+
      "FROM homepage_banners WHERE is_active=TRUE AND (starts_at IS NULL OR starts_at<=NOW()) "+
      "AND (ends_at IS NULL OR ends_at>NOW()) ORDER BY position ASC,created_at DESC,id DESC");
    response.setHeader("Cache-Control","public, max-age=60, stale-while-revalidate=300");
    response.json({data:{banners:rows.rows}});
  });
  return router;
}
