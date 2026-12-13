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

test("Manager/Owner order transitions maintain inventory, shipment and COD invariants", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const ownerUsername = "qa-order-owner-" + suffix;
  const ownerEmail = "qa-order-owner-" + suffix + "@example.test";
  const managerUsername = "qa-order-manager-" + suffix;
  const managerEmail = "qa-order-manager-" + suffix + "@example.test";
  const ownerPassword = ["QA", "order", "owner", suffix, "2026"].join("-");
  const managerPassword = ["QA", "order", "manager", suffix, "2026"].join("-");
  const server = createServer(createApp({ config, database, logger }));
  const cleanup = {
    ownerId: undefined as string | undefined,
    managerId: undefined as string | undefined,
    categoryId: undefined as string | undefined,
    productId: undefined as string | undefined,
    variantId: undefined as string | undefined,
    orderIds: [] as string[],
  };

  context.after(async () => {
    if (cleanup.orderIds.length > 0) {
      await database.query("DELETE FROM admin_audit_logs WHERE resource_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM order_status_history WHERE order_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM inventory_movements WHERE reference_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM payments WHERE order_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM shipments WHERE order_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM order_items WHERE order_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM orders WHERE id = ANY($1::UUID[])", [cleanup.orderIds]);
    }
    if (cleanup.variantId) await database.query("DELETE FROM inventory_movements WHERE product_variant_id = $1", [cleanup.variantId]);
    if (cleanup.variantId) await database.query("DELETE FROM product_variants WHERE id = $1", [cleanup.variantId]);
    if (cleanup.productId) await database.query("DELETE FROM products WHERE id = $1", [cleanup.productId]);
    if (cleanup.categoryId) await database.query("DELETE FROM categories WHERE id = $1", [cleanup.categoryId]);
    const adminIds = [cleanup.ownerId, cleanup.managerId].filter((value): value is string => Boolean(value));
    if (adminIds.length > 0) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = ANY($1::UUID[])", [adminIds]);
      await database.query("DELETE FROM admin_users WHERE id = ANY($1::UUID[])", [adminIds]);
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);
  const owner = await bootstrapInitialOwner(database, {
    username: ownerUsername,
    email: ownerEmail,
    password: ownerPassword,
  });
  cleanup.ownerId = owner.id;
  const managerHash = await hashPassword(managerPassword);
  const manager = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO admin_users (username, email, password_hash, role) " +
    "VALUES ($1, $2, $3, 'manager') RETURNING id",
    [managerUsername, managerEmail, managerHash],
  );
  cleanup.managerId = manager.rows[0]?.id;
  assert.ok(cleanup.managerId);

  const category = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO categories (slug, name_en) VALUES ($1, 'QA Order Category') RETURNING id",
    ["qa-order-" + suffix],
  );
  cleanup.categoryId = category.rows[0]?.id;
  assert.ok(cleanup.categoryId);

  const product = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO products (category_id, slug, name_en) VALUES ($1, $2, 'QA Order Perfume') RETURNING id",
    [cleanup.categoryId, "qa-order-product-" + suffix],
  );
  cleanup.productId = product.rows[0]?.id;
  assert.ok(cleanup.productId);

  const variant = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO product_variants (product_id, sku, size_ml, price_paisa, stock_on_hand, stock_reserved) " +
    "VALUES ($1, $2, 50, 10000, 5, 0) RETURNING id",
    [cleanup.productId, "QA-ORDER-" + suffix],
  );
  cleanup.variantId = variant.rows[0]?.id;
  assert.ok(cleanup.variantId);

  async function makeOrder(quantity: number, label: string): Promise<{ id: string; orderNumber: string }> {
    const orderNumber = "NP-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") +
      "-" + randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
    const idempotencyKey = "qa-admin-order-" + suffix + "-" + label;
    const total = 10_000 * quantity + 1_200;
    const created = await database.query<{ id: string } & QueryResultRow>(
      "INSERT INTO orders (order_number, status, payment_status, payment_method, currency, " +
      "customer_name, customer_email, customer_phone_e164, shipping_address_snapshot, " +
      "subtotal_paisa, discount_paisa, shipping_paisa, tax_paisa, total_paisa, idempotency_key) " +
      "VALUES ($1, 'pending', 'pending', 'cod', 'BDT', 'QA Order Customer', $2, '+8801712345678', " +
      "$3::JSONB, $4, 0, 1200, 0, $5, $6) RETURNING id",
      [
        orderNumber, "customer-" + suffix + "@example.test",
        JSON.stringify({ recipientName: "QA", addressLine1: "1 Test Road", city: "Dhaka", district: "Dhaka", countryCode: "BD" }),
        10_000 * quantity, total, idempotencyKey,
      ],
    );
    const id = created.rows[0]?.id;
    if (!id) throw new Error("Order fixture was not created.");
    cleanup.orderIds.push(id);

    await database.query(
      "INSERT INTO order_items (order_id, product_id, product_variant_id, sku_snapshot, " +
      "product_name_en_snapshot, product_name_bn_snapshot, size_ml_snapshot, unit_price_paisa, quantity, line_total_paisa) " +
      "VALUES ($1, $2, $3, $4, 'QA Order Perfume', 'কিউএ অর্ডার পারফিউম', 50, 10000, $5, $6)",
      [id, cleanup.productId, cleanup.variantId, "QA-ORDER-" + suffix, quantity, 10_000 * quantity],
    );
    await database.query(
      "UPDATE product_variants SET stock_reserved = stock_reserved + $1 WHERE id = $2",
      [quantity, cleanup.variantId],
    );
    await database.query(
      "INSERT INTO inventory_movements (product_variant_id, movement_type, quantity_delta, reference_type, reference_id, note) " +
      "VALUES ($1, 'reserved', $2, 'order', $3, 'Reserved by test fixture')",
      [cleanup.variantId, -quantity, id],
    );
    await database.query(
      "INSERT INTO payments (order_id, method, status, amount_paisa, currency, idempotency_key) " +
      "VALUES ($1, 'cod', 'pending', $2, 'BDT', $3)",
      [id, total, idempotencyKey + "-payment"],
    );
    await database.query(
      "INSERT INTO order_status_history (order_id, from_status, to_status, actor_type, note) " +
      "VALUES ($1, NULL, 'pending', 'system', 'Test order created')",
      [id],
    );
    return { id, orderNumber };
  }

  const orderToDeliver = await makeOrder(2, "deliver");
  const orderToCancel = await makeOrder(1, "cancel");

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Admin order test server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const jsonHeaders = { "Content-Type": "application/json" };

  const unauthorized = await fetch(base + "/api/v1/admin/orders");
  assert.equal(unauthorized.status, 401);

  const managerLogin = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: managerEmail, password: managerPassword }),
  });
  assert.equal(managerLogin.status, 200);
  const managerPayload = await managerLogin.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(managerPayload.data.admin.role, "manager");
  const managerAuth = { Authorization: "Bearer " + managerPayload.data.accessToken };

  const list = await fetch(base + "/api/v1/admin/orders?status=pending&limit=10", { headers: managerAuth });
  assert.equal(list.status, 200);
  const listPayload = await list.json() as { data: { orders: Array<{ id: string }>; pagination: { total: number } } };
  assert.ok(listPayload.data.orders.some((item) => item.id === orderToDeliver.id));
  assert.ok(listPayload.data.orders.some((item) => item.id === orderToCancel.id));
  assert.equal(listPayload.data.pagination.total, 2);

  const transitions: Array<{ status: string; body: Record<string, unknown> }> = [
    { status: "confirmed", body: { status: "confirmed" } },
    { status: "processing", body: { status: "processing" } },
    {
      status: "shipped",
      body: {
        status: "shipped",
        shipment: {
          courierProvider: "Manual Test Courier",
          courierConsignmentId: "TEST-" + suffix,
          trackingUrl: "https://tracking.example.test/" + suffix,
        },
      },
    },
    { status: "delivered", body: { status: "delivered" } },
  ];
  for (const transition of transitions) {
    const response = await fetch(base + "/api/v1/admin/orders/" + orderToDeliver.id + "/status", {
      method: "PATCH",
      headers: { ...jsonHeaders, ...managerAuth },
      body: JSON.stringify(transition.body),
    });
    assert.equal(response.status, 200, "status transition to " + transition.status);
  }

  const inventoryAfterDelivery = await database.query<{
    stock_on_hand: number; stock_reserved: number;
  } & QueryResultRow>(
    "SELECT stock_on_hand, stock_reserved FROM product_variants WHERE id = $1",
    [cleanup.variantId],
  );
  assert.equal(inventoryAfterDelivery.rows[0]?.stock_on_hand, 3);
  assert.equal(inventoryAfterDelivery.rows[0]?.stock_reserved, 1);

  const codPayment = await fetch(base + "/api/v1/admin/orders/" + orderToDeliver.id + "/cod-payment", {
    method: "POST",
    headers: { ...jsonHeaders, ...managerAuth },
    body: JSON.stringify({ note: "COD remittance confirmed by operations." }),
  });
  assert.equal(codPayment.status, 200);
  const codPayload = await codPayment.json() as { data: { paymentStatus: string } };
  assert.equal(codPayload.data.paymentStatus, "paid");

  const detail = await fetch(base + "/api/v1/admin/orders/" + orderToDeliver.id, { headers: managerAuth });
  assert.equal(detail.status, 200);
  const detailPayload = await detail.json() as {
    data: {
      order: { status: string; paymentStatus: string };
      shipments: Array<{ status: string; codAmountPaisa: number }>;
      statusHistory: Array<{ toStatus: string; actorType: string }>;
      payments: Array<{ status: string }>;
    };
  };
  assert.equal(detailPayload.data.order.status, "delivered");
  assert.equal(detailPayload.data.order.paymentStatus, "paid");
  assert.equal(detailPayload.data.shipments[0]?.status, "delivered");
  assert.equal(detailPayload.data.shipments[0]?.codAmountPaisa, 0);
  assert.equal(detailPayload.data.payments[0]?.status, "paid");
  assert.deepEqual(detailPayload.data.statusHistory.map((event) => event.toStatus), [
    "pending", "confirmed", "processing", "shipped", "delivered",
  ]);
  assert.ok(detailPayload.data.statusHistory.some((event) => event.actorType === "admin"));

  const cancel = await fetch(base + "/api/v1/admin/orders/" + orderToCancel.id + "/status", {
    method: "PATCH",
    headers: { ...jsonHeaders, ...managerAuth },
    body: JSON.stringify({ status: "cancelled", note: "Customer requested cancellation before dispatch." }),
  });
  assert.equal(cancel.status, 200);

  const inventoryAfterCancel = await database.query<{
    stock_on_hand: number; stock_reserved: number;
  } & QueryResultRow>(
    "SELECT stock_on_hand, stock_reserved FROM product_variants WHERE id = $1",
    [cleanup.variantId],
  );
  assert.equal(inventoryAfterCancel.rows[0]?.stock_on_hand, 3);
  assert.equal(inventoryAfterCancel.rows[0]?.stock_reserved, 0);

  const invalidTransition = await fetch(base + "/api/v1/admin/orders/" + orderToCancel.id + "/status", {
    method: "PATCH",
    headers: { ...jsonHeaders, ...managerAuth },
    body: JSON.stringify({ status: "confirmed" }),
  });
  assert.equal(invalidTransition.status, 409);

  const movements = await database.query<{ movement_type: string; quantity_delta: number } & QueryResultRow>(
    "SELECT movement_type, quantity_delta FROM inventory_movements WHERE reference_id = ANY($1::UUID[])",
    [cleanup.orderIds],
  );
  assert.ok(movements.rows.some((row) => row.movement_type === "sold" && row.quantity_delta === -2));
  assert.ok(movements.rows.some((row) => row.movement_type === "released" && row.quantity_delta === 1));

  const audit = await database.query<{ action: string } & QueryResultRow>(
    "SELECT action FROM admin_audit_logs WHERE admin_user_id = $1 AND resource_id = $2 ORDER BY created_at",
    [cleanup.managerId, orderToDeliver.id],
  );
  assert.ok(audit.rows.some((row) => row.action === "order_status_changed"));
  assert.ok(audit.rows.some((row) => row.action === "cod_payment_collected"));
});
