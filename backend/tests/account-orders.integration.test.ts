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

test("registered customers can view only their own order history and snapshots", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const customerOneEmail = "qa-orders-one-" + suffix + "@example.test";
  const customerTwoEmail = "qa-orders-two-" + suffix + "@example.test";
  const customerOnePassword = ["QA", "orders", "customer", suffix, "2026"].join("-");
  const customerTwoPassword = ["QA", "orders", "other", suffix, "2026"].join("-");
  const server = createServer(createApp({ config, database, logger }));
  const cleanup = { customerIds: [] as string[], orderIds: [] as string[] };

  context.after(async () => {
    if (cleanup.orderIds.length > 0) {
      const ids = cleanup.orderIds;
      await database.query("DELETE FROM order_items WHERE order_id = ANY($1::UUID[])", [ids]);
      await database.query("DELETE FROM shipments WHERE order_id = ANY($1::UUID[])", [ids]);
      await database.query("DELETE FROM payments WHERE order_id = ANY($1::UUID[])", [ids]);
      await database.query("DELETE FROM orders WHERE id = ANY($1::UUID[])", [ids]);
    }
    if (cleanup.customerIds.length > 0) {
      await database.query("DELETE FROM customers WHERE id = ANY($1::UUID[])", [cleanup.customerIds]);
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);

  async function makeCustomer(email: string, fullName: string, password: string): Promise<string> {
    const passwordHash = await hashPassword(password);
    const inserted = await database.query<{ id: string } & QueryResultRow>(
      "INSERT INTO customers (full_name, email, password_hash, status, email_verified_at) " +
      "VALUES ($1, $2, $3, 'active', NOW()) RETURNING id",
      [fullName, email, passwordHash],
    );
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error("Customer test fixture was not created.");
    cleanup.customerIds.push(id);
    return id;
  }

  async function makeOrder(customerId: string, email: string, idempotencyKey: string): Promise<string> {
    const random = randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
    const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const orderNumber = "NP-" + date + "-" + random;
    const address = {
      recipientName: "QA Recipient",
      addressLine1: "12 Test Road",
      city: "Dhaka",
      district: "Dhaka",
      countryCode: "BD",
    };
    const inserted = await database.query<{ id: string } & QueryResultRow>(
      "INSERT INTO orders (order_number, customer_id, status, payment_status, payment_method, currency, " +
      "customer_name, customer_email, customer_phone_e164, shipping_address_snapshot, " +
      "subtotal_paisa, discount_paisa, shipping_paisa, tax_paisa, total_paisa, idempotency_key) " +
      "VALUES ($1, $2, 'pending', 'pending', 'cod', 'BDT', $3, $4, $5, $6::JSONB, $7, 0, $8, 0, $9, $10) " +
      "RETURNING id",
      [
        orderNumber, customerId, "QA Customer", email, "+8801712345678",
        JSON.stringify(address), 10_000, 1_200, 11_200, idempotencyKey,
      ],
    );
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error("Order test fixture was not created.");
    cleanup.orderIds.push(id);
    await database.query(
      "INSERT INTO order_items (order_id, sku_snapshot, product_name_en_snapshot, " +
      "product_name_bn_snapshot, size_ml_snapshot, unit_price_paisa, quantity, line_total_paisa) " +
      "VALUES ($1, 'QA-PERFUME-50', 'QA Perfume', 'কিউএ পারফিউম', 50, 10000, 1, 10000)",
      [id],
    );
    return orderNumber;
  }

  const customerOneId = await makeCustomer(customerOneEmail, "QA Customer One", customerOnePassword);
  const customerTwoId = await makeCustomer(customerTwoEmail, "QA Customer Two", customerTwoPassword);
  const orderOne = await makeOrder(customerOneId, customerOneEmail, "qa-order-one-" + suffix);
  const orderTwo = await makeOrder(customerOneId, customerOneEmail, "qa-order-two-" + suffix);
  const otherOrder = await makeOrder(customerTwoId, customerTwoEmail, "qa-order-other-" + suffix);

  const loginOne = await fetch("http://127.0.0.1:0/health").catch(() => null);
  void loginOne;

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Account order test server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const jsonHeaders = { "Content-Type": "application/json" };

  const missingAuth = await fetch(base + "/api/v1/account/orders");
  assert.equal(missingAuth.status, 401);

  const customerOneLogin = await fetch(base + "/api/v1/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: customerOneEmail, password: customerOnePassword }),
  });
  assert.equal(customerOneLogin.status, 200);
  const onePayload = await customerOneLogin.json() as { data: { accessToken: string } };
  const oneAuth = { Authorization: "Bearer " + onePayload.data.accessToken };

  const firstPage = await fetch(base + "/api/v1/account/orders?page=1&limit=1", { headers: oneAuth });
  assert.equal(firstPage.status, 200);
  const firstPayload = await firstPage.json() as {
    data: { orders: Array<{ orderNumber: string; itemCount: number; totalPaisa: number }>; pagination: { hasMore: boolean } };
  };
  assert.equal(firstPayload.data.orders.length, 1);
  assert.equal(firstPayload.data.pagination.hasMore, true);
  assert.equal(firstPayload.data.orders[0]?.itemCount, 1);
  assert.equal(firstPayload.data.orders[0]?.totalPaisa, 11_200);

  const secondPage = await fetch(base + "/api/v1/account/orders?page=2&limit=1", { headers: oneAuth });
  assert.equal(secondPage.status, 200);
  const secondPayload = await secondPage.json() as { data: { orders: Array<{ orderNumber: string }>; pagination: { hasMore: boolean } } };
  assert.equal(secondPayload.data.orders.length, 1);
  assert.equal(secondPayload.data.pagination.hasMore, false);

  const detail = await fetch(base + "/api/v1/account/orders/" + orderOne, { headers: oneAuth });
  assert.equal(detail.status, 200);
  const detailPayload = await detail.json() as {
    data: {
      order: { orderNumber: string; totalPaisa: number; shippingAddress: { recipientName: string } };
      items: Array<{ nameEn: string; unitPricePaisa: number }>;
      payments: unknown[];
      shipments: unknown[];
    };
  };
  assert.equal(detailPayload.data.order.orderNumber, orderOne);
  assert.equal(detailPayload.data.order.shippingAddress.recipientName, "QA Recipient");
  assert.equal(detailPayload.data.items[0]?.nameEn, "QA Perfume");
  assert.equal(detailPayload.data.items[0]?.unitPricePaisa, 10_000);

  const crossCustomerAttempt = await fetch(base + "/api/v1/account/orders/" + otherOrder, { headers: oneAuth });
  assert.equal(crossCustomerAttempt.status, 404);

  const customerTwoLogin = await fetch(base + "/api/v1/auth/login", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ identifier: customerTwoEmail, password: customerTwoPassword }),
  });
  assert.equal(customerTwoLogin.status, 200);
  const twoPayload = await customerTwoLogin.json() as { data: { accessToken: string } };
  const otherOwnOrder = await fetch(base + "/api/v1/account/orders/" + otherOrder, {
    headers: { Authorization: "Bearer " + twoPayload.data.accessToken },
  });
  assert.equal(otherOwnOrder.status, 200);

  const invalidNumber = await fetch(base + "/api/v1/account/orders/not-an-order", { headers: oneAuth });
  assert.equal(invalidNumber.status, 400);
});
