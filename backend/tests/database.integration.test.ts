import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { runMigrations } from "../src/db/migrate.js";
import { createDatabasePool } from "../src/db/pool.js";
import { createLogger } from "../src/observability/logger.js";
import type { QueryResultRow } from "pg";
import type { OtpDelivery, OtpDeliveryMessage } from "../src/modules/auth/auth.service.js";

test("PostgreSQL migrations are repeatable and the public catalogue reads real rows", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().slice(0, 8);
  const categorySlug = `qa-category-${suffix}`;
  const productSlug = `qa-fragrance-${suffix}`;
  const cleanup = {
    categoryId: undefined as string | undefined,
    productId: undefined as string | undefined,
    cartId: undefined as string | undefined,
  };
  const otpMessages: OtpDeliveryMessage[] = [];
  const otpDelivery: OtpDelivery = { send: async (message) => { otpMessages.push(message); } };
  const server = createServer(createApp({ config, database, logger, otpDelivery }));

  context.after(async () => {
    if (cleanup.cartId) await database.query("DELETE FROM carts WHERE id = $1", [cleanup.cartId]);
    if (cleanup.productId) await database.query("DELETE FROM products WHERE id = $1", [cleanup.productId]);
    if (cleanup.categoryId) await database.query("DELETE FROM categories WHERE id = $1", [cleanup.categoryId]);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  const applied = await runMigrations(database);
  assert.deepEqual(applied, [], "the workflow must have applied migrations before integration tests");

  const category = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO categories (slug, name_en) VALUES ($1, $2) RETURNING id",
    [categorySlug, "QA Fragrance Family"],
  );
  cleanup.categoryId = category.rows[0]?.id;
  assert.ok(cleanup.categoryId);

  const product = await database.query<{ id: string } & QueryResultRow>(`
    INSERT INTO products (
      category_id, slug, name_en, short_description_en, description_en,
      fragrance_family, status, published_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, 'published', NOW())
    RETURNING id
  `, [cleanup.categoryId, productSlug, "QA Quality Test Eau de Parfum", "Integration test scent", "Test-only product record", "Woody"]);
  cleanup.productId = product.rows[0]?.id;
  assert.ok(cleanup.productId);

  const variant = await database.query<{ id: string } & QueryResultRow>(`
    INSERT INTO product_variants (product_id, sku, size_ml, price_paisa, stock_on_hand, stock_reserved, is_default)
    VALUES ($1, $2, 50, 15900, 4, 1, TRUE)
    RETURNING id
  `, [cleanup.productId, `QA-${suffix}`]);
  const variantId = variant.rows[0]?.id;
  assert.ok(variantId);

  await database.query(`
    INSERT INTO product_media (product_id, asset_kind, url, alt_text_en, is_primary)
    VALUES ($1, 'image', $2, 'QA product bottle', TRUE)
  `, [cleanup.productId, "https://assets.example.test/qa-fragrance.webp"]);
  await database.query(`
    INSERT INTO product_notes (product_id, stage, name_en)
    VALUES ($1, 'top', 'Bergamot')
  `, [cleanup.productId]);

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Integration API did not bind to a TCP port.");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const listResponse = await fetch(
    `${baseUrl}/api/v1/products?category=${categorySlug}&q=Quality%20Test&page=1&limit=12`,
  );
  assert.equal(listResponse.status, 200);
  const list = await listResponse.json() as {
    data: Array<{ slug: string; variant: { pricePaisa: number; stockAvailable: number } }>;
    meta: { totalItems: number };
  };
  assert.equal(list.meta.totalItems, 1);
  assert.equal(list.data[0]?.slug, productSlug);
  assert.equal(list.data[0]?.variant.pricePaisa, 15_900);
  assert.equal(list.data[0]?.variant.stockAvailable, 3);

  const detailResponse = await fetch(`${baseUrl}/api/v1/products/${productSlug}`);
  assert.equal(detailResponse.status, 200);
  const detail = await detailResponse.json() as {
    data: {
      product: { slug: string; model3dUrl: string | null };
      media: Array<{ kind: string; altEn: string | null }>;
      notes: Array<{ stage: string; nameEn: string }>;
    };
  };
  assert.equal(detail.data.product.slug, productSlug);
  assert.equal(detail.data.media[0]?.kind, "image");
  assert.equal(detail.data.notes[0]?.stage, "top");
  assert.equal(detail.data.notes[0]?.nameEn, "Bergamot");

  const categoryResponse = await fetch(`${baseUrl}/api/v1/categories`);
  assert.equal(categoryResponse.status, 200);
  const categories = await categoryResponse.json() as { data: Array<{ slug: string; productCount: number }> };
  assert.ok(categories.data.some((item) => item.slug === categorySlug && item.productCount === 1));

  const createdResponse = await fetch(`${baseUrl}/api/v1/cart`, { method: "POST" });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json() as { data: { cartId: string; cartToken: string; expiresInDays: number } };
  cleanup.cartId = created.data.cartId;
  const cartToken = created.data.cartToken;
  assert.equal(created.data.expiresInDays, 30);
  assert.match(cartToken, /^[A-Za-z0-9_-]{43}$/);

  const noToken = await fetch(`${baseUrl}/api/v1/cart`);
  assert.equal(noToken.status, 401);

  const headers = { "X-Cart-Token": cartToken, "Content-Type": "application/json" };
  const add = await fetch(`${baseUrl}/api/v1/cart/items`, {
    method: "POST",
    headers,
    body: JSON.stringify({ variantId, quantity: 1 }),
  });
  assert.equal(add.status, 200);
  const added = await add.json() as {
    data: { items: Array<{ id: string; quantity: number; unitPricePaisa: number }>; subtotalPaisa: number };
  };
  const itemId = added.data.items[0]?.id;
  assert.ok(itemId);
  assert.equal(added.data.items[0]?.quantity, 1);
  assert.equal(added.data.items[0]?.unitPricePaisa, 15_900);
  assert.equal(added.data.subtotalPaisa, 15_900);

  // Simultaneous increments must serialize on the cart/variant rows; stock is 3 units.
  const concurrent = await Promise.all([
    fetch(`${baseUrl}/api/v1/cart/items`, { method: "POST", headers, body: JSON.stringify({ variantId, quantity: 2 }) }),
    fetch(`${baseUrl}/api/v1/cart/items`, { method: "POST", headers, body: JSON.stringify({ variantId, quantity: 2 }) }),
  ]);
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [200, 409]);

  const outOfStock = await fetch(`${baseUrl}/api/v1/cart/items`, {
    method: "POST",
    headers,
    body: JSON.stringify({ variantId, quantity: 1 }),
  });
  assert.equal(outOfStock.status, 409);

  const update = await fetch(`${baseUrl}/api/v1/cart/items/${itemId}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ quantity: 2 }),
  });
  assert.equal(update.status, 200);
  const updated = await update.json() as { data: { items: Array<{ quantity: number }>; subtotalPaisa: number } };
  assert.equal(updated.data.items[0]?.quantity, 2);
  assert.equal(updated.data.subtotalPaisa, 31_800);

  const remove = await fetch(`${baseUrl}/api/v1/cart/items/${itemId}`, {
    method: "DELETE",
    headers,
  });
  assert.equal(remove.status, 200);
  const removed = await remove.json() as { data: { items: unknown[]; subtotalPaisa: number } };
  assert.deepEqual(removed.data.items, []);
  assert.equal(removed.data.subtotalPaisa, 0);

  const clear = await fetch(`${baseUrl}/api/v1/cart`, { method: "DELETE", headers });
  assert.equal(clear.status, 200);
});
