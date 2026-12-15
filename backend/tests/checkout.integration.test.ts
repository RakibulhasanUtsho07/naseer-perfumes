import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { QueryResultRow } from "pg";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { runMigrations } from "../src/db/migrate.js";
import { createDatabasePool } from "../src/db/pool.js";
import { createLogger } from "../src/observability/logger.js";
import { hashOpaqueToken, keyedHash } from "../src/modules/auth/auth.security.js";

type CreatedCart = { cartId: string; cartToken: string };

test("checkout gates on settings, snapshots prices, reserves stock and is idempotent under concurrency", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
  const categorySlug = "qa-checkout-" + suffix;
  const productSlug = "qa-order-product-" + suffix;
  const cartTokens: string[] = [];
  const cartIds: string[] = [];
  const orderIds: string[] = [];
  const idemKeys: string[] = [];
  const cleanup = {
    categoryId: undefined as string | undefined,
    productId: undefined as string | undefined,
    couponId: undefined as string | undefined,
    originalSetting: undefined as { value: unknown; is_public: boolean } | undefined,
    hadSetting: false,
  };

  const server = createServer(createApp({ config, database, logger }));

  context.after(async () => {
    if (idemKeys.length) {
      await database.query("DELETE FROM idempotency_keys WHERE key = ANY($1::TEXT[])", [idemKeys]);
    }
    if (orderIds.length) {
      await database.query("DELETE FROM payments WHERE order_id = ANY($1::UUID[])", [orderIds]);
      await database.query("DELETE FROM shipments WHERE order_id = ANY($1::UUID[])", [orderIds]);
      await database.query("DELETE FROM inventory_movements WHERE reference_id = ANY($1::UUID[])", [orderIds]);
      await database.query("DELETE FROM orders WHERE id = ANY($1::UUID[])", [orderIds]);
    }
    if (cleanup.couponId) await database.query("DELETE FROM coupons WHERE id = $1", [cleanup.couponId]);
    for (const cartId of cartIds) await database.query("DELETE FROM carts WHERE id = $1", [cartId]);
    if (cleanup.productId) await database.query("DELETE FROM products WHERE id = $1", [cleanup.productId]);
    if (cleanup.categoryId) await database.query("DELETE FROM categories WHERE id = $1", [cleanup.categoryId]);

    if (cleanup.hadSetting && cleanup.originalSetting) {
      const savedSetting = cleanup.originalSetting;
      await database.query(
        "INSERT INTO site_settings (key, value, is_public) VALUES ('checkout_config', $1::JSONB, $2) " +
        "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, is_public = EXCLUDED.is_public, updated_at = NOW()",
        [JSON.stringify(savedSetting.value), savedSetting.is_public],
      );
    } else {
      await database.query("DELETE FROM site_settings WHERE key = 'checkout_config'");
    }


    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);

  const previous = await database.query<{ value: unknown; is_public: boolean } & QueryResultRow>(
    "SELECT value, is_public FROM site_settings WHERE key = 'checkout_config'",
  );
  cleanup.hadSetting = previous.rows.length > 0;
  cleanup.originalSetting = previous.rows[0];

  await database.query("DELETE FROM site_settings WHERE key = 'checkout_config'");

  const category = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO categories (slug, name_en) VALUES ($1, $2) RETURNING id",
    [categorySlug, "QA Checkout Category"],
  );
  cleanup.categoryId = category.rows[0]?.id;
  assert.ok(cleanup.categoryId);

  const product = await database.query<{ id: string } & QueryResultRow>(`
    INSERT INTO products (
      category_id, slug, name_en, status, published_at
    ) VALUES ($1, $2, 'QA Checkout Fragrance', 'published', NOW())
    RETURNING id
  `, [cleanup.categoryId, productSlug]);
  cleanup.productId = product.rows[0]?.id;
  assert.ok(cleanup.productId);

  const primaryVariant = await database.query<{ id: string } & QueryResultRow>(`
    INSERT INTO product_variants (
      product_id, sku, size_ml, price_paisa, stock_on_hand, stock_reserved, is_default
    ) VALUES ($1, $2, 50, 10000, 2, 0, TRUE)
    RETURNING id
  `, [cleanup.productId, "QA-CHECKOUT-" + suffix]);
  const primaryVariantId = primaryVariant.rows[0]?.id;
  assert.ok(primaryVariantId);

  const scarceVariant = await database.query<{ id: string } & QueryResultRow>(`
    INSERT INTO product_variants (
      product_id, sku, size_ml, price_paisa, stock_on_hand, stock_reserved, is_default
    ) VALUES ($1, $2, 10, 5000, 1, 0, FALSE)
    RETURNING id
  `, [cleanup.productId, "QA-SCARCE-" + suffix]);
  const scarceVariantId = scarceVariant.rows[0]?.id;
  assert.ok(scarceVariantId);

  const coupon = await database.query<{ id: string } & QueryResultRow>(`
    INSERT INTO coupons (
      code, discount_type, discount_value, minimum_order_paisa,
      starts_at, expires_at, maximum_uses, per_customer_limit
    ) VALUES ($1, 'percentage', 10, 0, NOW() - INTERVAL '1 minute',
      NOW() + INTERVAL '1 day', 5, 1)
    RETURNING id
  `, ["QA10-" + suffix]);
  cleanup.couponId = coupon.rows[0]?.id;
  assert.ok(cleanup.couponId);

  const addCart = async (variantId: string): Promise<CreatedCart> => {
    const createdResponse = await fetch(`${base}/api/v1/cart`, { method: "POST" });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json() as { data: CreatedCart };
    cartTokens.push(created.data.cartToken);
    cartIds.push(created.data.cartId);

    const addResponse = await fetch(`${base}/api/v1/cart/items`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cart-Token": created.data.cartToken,
      },
      body: JSON.stringify({ variantId, quantity: 1 }),
    });
    assert.equal(addResponse.status, 200);
    return created.data;
  };

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Checkout test server did not bind.");
  const base = `http://127.0.0.1:${address.port}`;

  const firstCart = await addCart(primaryVariantId);
  const checkoutBody = {
    customerName: "QA Checkout Customer",
    email: "checkout-" + suffix + "@example.test",
    phone: "+8801712345678",
    shippingAddress: {
      recipientName: "QA Checkout Customer",
      addressLine1: "12 Test Road",
      area: "Dhanmondi",
      city: "Dhaka",
      district: "Dhaka",
      postalCode: "1209",
      countryCode: "BD",
    },
    paymentMethod: "cod",
    couponCode: "QA10-" + suffix,
    customerNote: "QA integration order",
  };
  const firstIdempotency = "checkout-first-" + suffix;
  const firstScopedIdem = keyedHash(
    config.OTP_HASH_SECRET,
    "checkout-idempotency",
    hashOpaqueToken(firstCart.cartToken) + ":" + firstIdempotency,
  );
  idemKeys.push(firstScopedIdem);

  const missingConfig = await fetch(`${base}/api/v1/orders/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Cart-Token": firstCart.cartToken,
      "Idempotency-Key": firstIdempotency,
    },
    body: JSON.stringify(checkoutBody),
  });
  assert.equal(missingConfig.status, 503);
  const missingConfigPayload = await missingConfig.json() as { error: { code: string } };
  assert.equal(missingConfigPayload.error.code, "CHECKOUT_CONFIGURATION_INCOMPLETE");

  const afterBlockedCheckout = await database.query<{ stock_reserved: number } & QueryResultRow>(
    "SELECT stock_reserved FROM product_variants WHERE id = $1",
    [primaryVariantId],
  );
  assert.equal(afterBlockedCheckout.rows[0]?.stock_reserved, 0);

  await database.query(
    "INSERT INTO site_settings (key, value, is_public) " +
    "VALUES ('checkout_config', $1::JSONB, FALSE) " +
    "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, is_public = EXCLUDED.is_public, updated_at = NOW()",
    [JSON.stringify({ shippingFeePaisa: 1200, taxRateBps: 500, codEnabled: true })],
  );

  const checkout = await fetch(`${base}/api/v1/orders/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Cart-Token": firstCart.cartToken,
      "Idempotency-Key": firstIdempotency,
    },
    body: JSON.stringify(checkoutBody),
  });
  assert.equal(checkout.status, 201);
  const checkoutPayload = await checkout.json() as {
    data: {
      orderId: string;
      orderNumber: string;
      orderAccessToken: string;
      subtotalPaisa: number;
      discountPaisa: number;
      shippingPaisa: number;
      taxPaisa: number;
      totalPaisa: number;
      replayed: boolean;
    };
  };
  orderIds.push(checkoutPayload.data.orderId);
  assert.equal(checkoutPayload.data.subtotalPaisa, 10_000);
  assert.equal(checkoutPayload.data.discountPaisa, 1_000);
  assert.equal(checkoutPayload.data.shippingPaisa, 1_200);
  assert.equal(checkoutPayload.data.taxPaisa, 450);
  assert.equal(checkoutPayload.data.totalPaisa, 10_650);
  assert.equal(checkoutPayload.data.replayed, false);
  assert.match(checkoutPayload.data.orderAccessToken, /^[a-f0-9]{64}$/);

  const snapshot = await database.query<{
    unit_price_paisa: string;
    line_total_paisa: string;
    quantity: number;
  } & QueryResultRow>(
    "SELECT unit_price_paisa::TEXT AS unit_price_paisa, line_total_paisa::TEXT AS line_total_paisa, quantity " +
    "FROM order_items WHERE order_id = $1",
    [checkoutPayload.data.orderId],
  );
  assert.equal(snapshot.rows[0]?.unit_price_paisa, "10000");
  assert.equal(snapshot.rows[0]?.line_total_paisa, "10000");
  assert.equal(snapshot.rows[0]?.quantity, 1);

  const reserved = await database.query<{ stock_reserved: number } & QueryResultRow>(
    "SELECT stock_reserved FROM product_variants WHERE id = $1",
    [primaryVariantId],
  );
  assert.equal(reserved.rows[0]?.stock_reserved, 1);

  const payment = await database.query<{ method: string; status: string; amount_paisa: string } & QueryResultRow>(
    "SELECT method, status, amount_paisa::TEXT AS amount_paisa FROM payments WHERE order_id = $1",
    [checkoutPayload.data.orderId],
  );
  assert.equal(payment.rows[0]?.method, "cod");
  assert.equal(payment.rows[0]?.status, "pending");
  assert.equal(payment.rows[0]?.amount_paisa, "10650");

  const readOrder = await fetch(`${base}/api/v1/orders/${checkoutPayload.data.orderNumber}`, {
    headers: { "X-Order-Token": checkoutPayload.data.orderAccessToken },
  });
  assert.equal(readOrder.status, 200);
  const readOrderPayload = await readOrder.json() as { data: { order: { totalPaisa: number }; items: unknown[] } };
  assert.equal(readOrderPayload.data.order.totalPaisa, 10_650);
  assert.equal(readOrderPayload.data.items.length, 1);

  const wrongOrderToken = await fetch(`${base}/api/v1/orders/${checkoutPayload.data.orderNumber}`, {
    headers: { "X-Order-Token": "0".repeat(64) },
  });
  assert.equal(wrongOrderToken.status, 404);

  const replay = await fetch(`${base}/api/v1/orders/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Cart-Token": firstCart.cartToken,
      "Idempotency-Key": firstIdempotency,
    },
    body: JSON.stringify(checkoutBody),
  });
  assert.equal(replay.status, 200);
  const replayPayload = await replay.json() as { data: { orderId: string; orderAccessToken: string; replayed: boolean } };
  assert.equal(replayPayload.data.orderId, checkoutPayload.data.orderId);
  assert.equal(replayPayload.data.orderAccessToken, checkoutPayload.data.orderAccessToken);
  assert.equal(replayPayload.data.replayed, true);

  const changedRequest = await fetch(`${base}/api/v1/orders/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Cart-Token": firstCart.cartToken,
      "Idempotency-Key": firstIdempotency,
    },
    body: JSON.stringify({ ...checkoutBody, customerName: "Different Customer" }),
  });
  assert.equal(changedRequest.status, 409);

  const couponAfter = await database.query<{ total_uses: number } & QueryResultRow>(
    "SELECT total_uses FROM coupons WHERE id = $1",
    [cleanup.couponId],
  );
  assert.equal(couponAfter.rows[0]?.total_uses, 1);

  const nonCodCart = await addCart(primaryVariantId);
  const nonCod = await fetch(`${base}/api/v1/orders/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Cart-Token": nonCodCart.cartToken,
      "Idempotency-Key": "checkout-non-cod-" + suffix,
    },
    body: JSON.stringify({ ...checkoutBody, paymentMethod: "bkash" }),
  });
  assert.equal(nonCod.status, 503);

  // A cart is not a reservation: two carts may both hold the last unit, but only one checkout can reserve it.
  const scarceCartA = await addCart(scarceVariantId);
  const scarceCartB = await addCart(scarceVariantId);
  const bodyWithoutCoupon = { ...checkoutBody, couponCode: undefined, customerNote: "Concurrent stock test" };
  const idemA = "checkout-race-A-" + suffix;
  const idemB = "checkout-race-B-" + suffix;
  idemKeys.push(
    keyedHash(config.OTP_HASH_SECRET, "checkout-idempotency", hashOpaqueToken(scarceCartA.cartToken) + ":" + idemA),
    keyedHash(config.OTP_HASH_SECRET, "checkout-idempotency", hashOpaqueToken(scarceCartB.cartToken) + ":" + idemB),
  );

  const concurrent = await Promise.all([
    fetch(`${base}/api/v1/orders/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cart-Token": scarceCartA.cartToken,
        "Idempotency-Key": idemA,
      },
      body: JSON.stringify(bodyWithoutCoupon),
    }),
    fetch(`${base}/api/v1/orders/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cart-Token": scarceCartB.cartToken,
        "Idempotency-Key": idemB,
      },
      body: JSON.stringify(bodyWithoutCoupon),
    }),
  ]);
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409]);

  const successful = concurrent.find((response) => response.status === 201);
  assert.ok(successful);
  const successfulPayload = await successful.json() as { data: { orderId: string; orderAccessToken: string } };
  orderIds.push(successfulPayload.data.orderId);

  const scarceStock = await database.query<{ stock_on_hand: number; stock_reserved: number } & QueryResultRow>(
    "SELECT stock_on_hand, stock_reserved FROM product_variants WHERE id = $1",
    [scarceVariantId],
  );
  assert.equal(scarceStock.rows[0]?.stock_on_hand, 1);
  assert.equal(scarceStock.rows[0]?.stock_reserved, 1);

});
