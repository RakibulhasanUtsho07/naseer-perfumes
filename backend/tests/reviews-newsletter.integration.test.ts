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
import { createAccessToken, hashPassword } from "../src/modules/auth/auth.security.js";
import { bootstrapInitialOwner } from "../src/modules/admin/bootstrap.js";
import type { NewsletterConfirmationMessage } from "../src/modules/newsletter/newsletter.routes.js";

test("verified-purchase reviews, moderation and double-opt-in newsletter controls persist safely", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const ownerUsername = "qa-reviews-owner-" + suffix;
  const ownerEmail = ownerUsername + "@example.test";
  const ownerPassword = ["QA", "reviews", "owner", suffix, "2026"].join("-");
  const managerUsername = "qa-reviews-manager-" + suffix;
  const managerEmail = managerUsername + "@example.test";
  const managerPassword = ["QA", "reviews", "manager", suffix, "2026"].join("-");
  const customerEmail = "qa-review-customer-" + suffix + "@example.test";
  const newsletterEmail = "qa-newsletter-" + suffix + "@example.test";
  const server = createServer;
  const deliveryMessages: NewsletterConfirmationMessage[] = [];
  const delivery = {
    sendConfirmation: async (message: NewsletterConfirmationMessage) => { deliveryMessages.push(message); },
  };
  const appServer = server(createApp({ config, database, logger, newsletterDelivery: delivery }));
  const noDeliveryServer = server(createApp({ config, database, logger }));
  const cleanup = {
    ownerId: undefined as string | undefined,
    managerId: undefined as string | undefined,
    customerId: undefined as string | undefined,
    sessionId: undefined as string | undefined,
    productIds: [] as string[],
    orderIds: [] as string[],
    reviewIds: [] as string[],
    subscriberIds: [] as string[],
    serversStarted: [] as Array<ReturnType<typeof server>>,
  };

  context.after(async () => {
    if (cleanup.reviewIds.length) {
      await database.query("DELETE FROM admin_audit_logs WHERE resource_id = ANY($1::UUID[])", [cleanup.reviewIds]);
      await database.query("DELETE FROM reviews WHERE id = ANY($1::UUID[])", [cleanup.reviewIds]);
    }
    if (cleanup.subscriberIds.length) {
      await database.query("DELETE FROM newsletter_subscribers WHERE id = ANY($1::UUID[])", [cleanup.subscriberIds]);
    }
    if (cleanup.orderIds.length) {
      await database.query("DELETE FROM order_items WHERE order_id = ANY($1::UUID[])", [cleanup.orderIds]);
      await database.query("DELETE FROM orders WHERE id = ANY($1::UUID[])", [cleanup.orderIds]);
    }
    if (cleanup.customerId) {
      await database.query("DELETE FROM customer_sessions WHERE customer_id = $1", [cleanup.customerId]);
      await database.query("DELETE FROM customers WHERE id = $1", [cleanup.customerId]);
    }
    if (cleanup.productIds.length) await database.query("DELETE FROM products WHERE id = ANY($1::UUID[])", [cleanup.productIds]);
    const admins = [cleanup.ownerId, cleanup.managerId].filter((value): value is string => Boolean(value));
    if (admins.length) {
      await database.query("DELETE FROM admin_audit_logs WHERE admin_user_id = ANY($1::UUID[])", [admins]);
      await database.query("DELETE FROM admin_users WHERE id = ANY($1::UUID[])", [admins]);
    }
    await database.query("DELETE FROM api_rate_limit_buckets");
    for (const item of cleanup.serversStarted) {
      if (item.listening) await new Promise<void>((resolve, reject) => {
        item.close((error) => error ? reject(error) : resolve());
        item.closeAllConnections();
      });
    }
    await database.end();
  });

  assert.deepEqual(await runMigrations(database), []);
  const owner = await bootstrapInitialOwner(database, { username: ownerUsername, email: ownerEmail, password: ownerPassword });
  cleanup.ownerId = owner.id;
  const managerHash = await hashPassword(managerPassword);
  const managerResult = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO admin_users (username, email, password_hash, role) VALUES ($1, $2, $3, 'manager') RETURNING id",
    [managerUsername, managerEmail, managerHash],
  );
  cleanup.managerId = managerResult.rows[0]?.id;
  assert.ok(cleanup.managerId);

  const customerResult = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO customers (full_name, email, password_hash, status, email_verified_at) " +
    "VALUES ($1, $2, 'not-used-by-token-fixture', 'active', NOW()) RETURNING id",
    ["QA Review Customer", customerEmail],
  );
  cleanup.customerId = customerResult.rows[0]?.id;
  assert.ok(cleanup.customerId);
  const session = await database.query<{ id: string } & QueryResultRow>(
    "INSERT INTO customer_sessions (customer_id, refresh_token_hash, expires_at) " +
    "VALUES ($1, $2, NOW() + INTERVAL '1 day') RETURNING id",
    [cleanup.customerId, "qa-review-session-" + suffix],
  );
  cleanup.sessionId = session.rows[0]?.id;
  assert.ok(cleanup.sessionId);
  const customerToken = createAccessToken(
    { customerId: cleanup.customerId, sessionId: cleanup.sessionId },
    config.AUTH_ACCESS_TOKEN_SECRET,
  );

  const createProduct = async (label: string): Promise<string> => {
    const result = await database.query<{ id: string } & QueryResultRow>(
      "INSERT INTO products (slug, name_en, status, published_at) VALUES ($1, $2, 'published', NOW()) RETURNING id",
      ["qa-review-" + label + "-" + suffix, "QA Review " + label],
    );
    const id = result.rows[0]?.id;
    assert.ok(id);
    cleanup.productIds.push(id);
    return id;
  };
  const firstProductId = await createProduct("first");
  const secondProductId = await createProduct("second");

  const createDeliveredOrder = async (productId: string, label: string): Promise<string> => {
    const orderNumber = "NP-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") +
      "-" + randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
    const idempotencyKey = "qa-review-" + suffix + "-" + label;
    const order = await database.query<{ id: string } & QueryResultRow>(
      "INSERT INTO orders (order_number, customer_id, status, payment_status, payment_method, currency, " +
      "customer_name, customer_email, customer_phone_e164, shipping_address_snapshot, " +
      "subtotal_paisa, discount_paisa, shipping_paisa, tax_paisa, total_paisa, idempotency_key) " +
      "VALUES ($1, $2, 'delivered', 'paid', 'cod', 'BDT', 'QA Review Customer', $3, '+8801712345678', " +
      "$4::JSONB, 10000, 0, 0, 0, 10000, $5) RETURNING id",
      [orderNumber, cleanup.customerId, customerEmail,
        JSON.stringify({ recipientName: "QA Customer", addressLine1: "1 QA Road", city: "Dhaka", district: "Dhaka", countryCode: "BD" }),
        idempotencyKey],
    );
    const orderId = order.rows[0]?.id;
    assert.ok(orderId);
    cleanup.orderIds.push(orderId);
    await database.query(
      "INSERT INTO order_items (order_id, product_id, sku_snapshot, product_name_en_snapshot, unit_price_paisa, quantity, line_total_paisa) " +
      "VALUES ($1, $2, $3, $4, 10000, 1, 10000)",
      [orderId, productId, "QA-REVIEW-" + label + "-" + suffix, "QA Review Product"],
    );
    return orderNumber;
  };
  const firstOrderNumber = await createDeliveredOrder(firstProductId, "first");
  const secondOrderNumber = await createDeliveredOrder(secondProductId, "second");

  const start = async (target: ReturnType<typeof server>) => {
    target.listen(0, "127.0.0.1");
    await once(target, "listening");
    cleanup.serversStarted.push(target);
    const address = target.address();
    if (!address || typeof address === "string") throw new Error("Review/newsletter server did not bind.");
    return "http://127.0.0.1:" + address.port;
  };
  const base = await start(appServer);
  const noDeliveryBase = await start(noDeliveryServer);
  const jsonHeaders = { "Content-Type": "application/json" };
  const jsonHeadersWithAuth = (auth: { Authorization: string }) => ({ ...jsonHeaders, ...auth });
  const customerAuth = { Authorization: "Bearer " + customerToken };

  const anonymousReview = await fetch(base + "/api/v1/account/reviews", {
    method: "POST", headers: jsonHeaders,
    body: JSON.stringify({ productId: firstProductId, orderNumber: firstOrderNumber, rating: 5, reviewText: "Excellent fragrance and lasting quality." }),
  });
  assert.equal(anonymousReview.status, 401);

  const missingPurchase = await fetch(base + "/api/v1/account/reviews", {
    method: "POST", headers: { ...jsonHeaders, ...customerAuth },
    body: JSON.stringify({ productId: firstProductId, orderNumber: secondOrderNumber, rating: 5, reviewText: "Excellent fragrance and lasting quality." }),
  });
  assert.equal(missingPurchase.status, 409);

  const created = await fetch(base + "/api/v1/account/reviews", {
    method: "POST", headers: { ...jsonHeaders, ...customerAuth },
    body: JSON.stringify({ productId: firstProductId, orderNumber: firstOrderNumber, rating: 5, title: "Long lasting", reviewText: "Excellent fragrance and lasting quality." }),
  });
  assert.equal(created.status, 201);
  const createdPayload = await created.json() as { data: { review: { id: string; status: string; orderId: string } } };
  const firstReviewId = createdPayload.data.review.id;
  cleanup.reviewIds.push(firstReviewId);
  assert.equal(createdPayload.data.review.status, "pending");
  assert.ok(createdPayload.data.review.orderId);

  const duplicate = await fetch(base + "/api/v1/account/reviews", {
    method: "POST", headers: { ...jsonHeaders, ...customerAuth },
    body: JSON.stringify({ productId: firstProductId, orderNumber: firstOrderNumber, rating: 4, reviewText: "Another review for this same product." }),
  });
  assert.equal(duplicate.status, 409);

  const secondCreated = await fetch(base + "/api/v1/account/reviews", {
    method: "POST", headers: { ...jsonHeaders, ...customerAuth },
    body: JSON.stringify({ productId: secondProductId, orderNumber: secondOrderNumber, rating: 2, reviewText: "The scent did not match the product description." }),
  });
  assert.equal(secondCreated.status, 201);
  const secondReviewPayload = await secondCreated.json() as { data: { review: { id: string; status: string } } };
  const secondReviewId = secondReviewPayload.data.review.id;
  cleanup.reviewIds.push(secondReviewId);

  const publicBeforeModeration = await fetch(base + "/api/v1/products/qa-review-first-" + suffix + "/reviews");
  assert.equal(publicBeforeModeration.status, 200);
  const publicBeforePayload = await publicBeforeModeration.json() as { data: { reviews: unknown[]; summary: { totalReviews: number } } };
  assert.equal(publicBeforePayload.data.reviews.length, 0);
  assert.equal(publicBeforePayload.data.summary.totalReviews, 0);

  const managerLogin = await fetch(base + "/api/v1/admin/auth/login", {
    method: "POST", headers: jsonHeaders,
    body: JSON.stringify({ identifier: managerEmail, password: managerPassword }),
  });
  assert.equal(managerLogin.status, 200);
  const managerPayload = await managerLogin.json() as { data: { accessToken: string; admin: { role: string } } };
  assert.equal(managerPayload.data.admin.role, "manager");
  const managerAuth = { Authorization: "Bearer " + managerPayload.data.accessToken };

  const pendingQueue = await fetch(base + "/api/v1/admin/reviews?status=pending", { headers: managerAuth });
  assert.equal(pendingQueue.status, 200);
  const queuePayload = await pendingQueue.json() as { data: { reviews: Array<{ id: string }>; pagination: { total: number } } };
  assert.ok(queuePayload.data.reviews.some((item) => item.id === firstReviewId));
  assert.ok(queuePayload.data.reviews.some((item) => item.id === secondReviewId));

  const approve = await fetch(base + "/api/v1/admin/reviews/" + firstReviewId + "/moderation", {
    method: "PATCH", headers: { ...jsonHeaders, ...managerAuth },
    body: JSON.stringify({ status: "approved", moderationNote: "Verified purchase and content reviewed." }),
  });
  assert.equal(approve.status, 200);
  const approvedPayload = await approve.json() as { data: { review: { status: string; moderationNote: string } } };
  assert.equal(approvedPayload.data.review.status, "approved");
  assert.equal(approvedPayload.data.review.moderationNote, "Verified purchase and content reviewed.");

  const reject = await fetch(base + "/api/v1/admin/reviews/" + secondReviewId + "/moderation", {
    method: "PATCH", headers: { ...jsonHeaders, ...managerAuth },
    body: JSON.stringify({ status: "rejected", moderationNote: "Does not meet review guidelines." }),
  });
  assert.equal(reject.status, 200);

  const publicAfterModeration = await fetch(base + "/api/v1/products/qa-review-first-" + suffix + "/reviews");
  assert.equal(publicAfterModeration.status, 200);
  const publicAfterPayload = await publicAfterModeration.json() as {
    data: { reviews: Array<{ rating: number; verifiedPurchase: boolean }>; summary: { totalReviews: number; averageRating: number } };
  };
  assert.equal(publicAfterPayload.data.reviews.length, 1);
  assert.equal(publicAfterPayload.data.summary.totalReviews, 1);
  assert.equal(publicAfterPayload.data.summary.averageRating, 5);
  assert.equal(publicAfterPayload.data.reviews[0]?.verifiedPurchase, true);

  const customerReviewList = await fetch(base + "/api/v1/account/reviews", { headers: customerAuth });
  assert.equal(customerReviewList.status, 200);
  const customerReviewPayload = await customerReviewList.json() as { data: { reviews: Array<{ id: string; status: string }> } };
  assert.equal(customerReviewPayload.data.reviews.length, 2);
  assert.equal(customerReviewPayload.data.reviews.some((item) => item.status === "rejected"), true);

  const noProvider = await fetch(noDeliveryBase + "/api/v1/newsletter/subscribe", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ email: "no-provider-" + suffix + "@example.test" }),
  });
  assert.equal(noProvider.status, 503);

  const subscribe = await fetch(base + "/api/v1/newsletter/subscribe", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ email: " " + newsletterEmail.toUpperCase() + " " }),
  });
  assert.equal(subscribe.status, 202);
  const subscribeResponseText = await subscribe.text();
  assert.equal(subscribeResponseText.includes(deliveryMessages[0]?.confirmationToken ?? "never-a-token"), false);
  assert.equal(deliveryMessages.length, 1);
  assert.equal(deliveryMessages[0]?.email, newsletterEmail);

  const subscriber = await database.query<{ id: string; status: string; confirmation_token_hash: string; unsubscribe_token_hash: string } & QueryResultRow>(
    "SELECT id, status, confirmation_token_hash, unsubscribe_token_hash FROM newsletter_subscribers WHERE LOWER(email) = $1",
    [newsletterEmail],
  );
  const subscriberRow = subscriber.rows[0];
  assert.ok(subscriberRow);
  cleanup.subscriberIds.push(subscriberRow.id);
  assert.equal(subscriberRow.status, "pending");
  assert.notEqual(subscriberRow.confirmation_token_hash, deliveryMessages[0]?.confirmationToken);
  assert.notEqual(subscriberRow.unsubscribe_token_hash, deliveryMessages[0]?.unsubscribeToken);

  const invalidConfirm = await fetch(base + "/api/v1/newsletter/confirm", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ token: "0".repeat(64) }),
  });
  assert.equal(invalidConfirm.status, 400);

  const confirm = await fetch(base + "/api/v1/newsletter/confirm", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ token: deliveryMessages[0]?.confirmationToken }),
  });
  assert.equal(confirm.status, 200);

  const managerSubscriberList = await fetch(base + "/api/v1/admin/newsletter/subscribers?status=active", { headers: managerAuth });
  assert.equal(managerSubscriberList.status, 200);
  const newsletterListPayload = await managerSubscriberList.json() as { data: { subscribers: Array<{ id: string; status: string }> } };
  assert.ok(newsletterListPayload.data.subscribers.some((item) => item.id === subscriberRow.id && item.status === "active"));

  // Repeating a subscribe request for an already-active address is idempotent:
  // no second confirmation message is sent and consent remains active.
  const duplicateActiveSubscribe = await fetch(base + "/api/v1/newsletter/subscribe", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ email: newsletterEmail }),
  });
  assert.equal(duplicateActiveSubscribe.status, 202);
  assert.equal(deliveryMessages.length, 1);
  const afterDuplicateSubscribe = await database.query<{ status: string } & QueryResultRow>(
    "SELECT status FROM newsletter_subscribers WHERE id = $1", [subscriberRow.id],
  );
  assert.equal(afterDuplicateSubscribe.rows[0]?.status, "active");

  const unsubscribe = await fetch(base + "/api/v1/newsletter/unsubscribe", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ token: deliveryMessages[0]?.unsubscribeToken }),
  });
  assert.equal(unsubscribe.status, 204);

  // A previously unsubscribed address can opt in again, but must reconfirm
  // using a fresh token pair.
  const resubscribe = await fetch(base + "/api/v1/newsletter/subscribe", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ email: newsletterEmail }),
  });
  assert.equal(resubscribe.status, 202);
  assert.equal(deliveryMessages.length, 2);
  const afterResubscribe = await database.query<{ status: string } & QueryResultRow>(
    "SELECT status FROM newsletter_subscribers WHERE id = $1", [subscriberRow.id],
  );
  assert.equal(afterResubscribe.rows[0]?.status, "pending");

  const staleConfirm = await fetch(base + "/api/v1/newsletter/confirm", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ token: deliveryMessages[0]?.confirmationToken }),
  });
  assert.equal(staleConfirm.status, 400);

  const adminUnsubscribe = await fetch(base + "/api/v1/admin/newsletter/subscribers/" + subscriberRow.id + "/unsubscribe", {
    method: "POST", headers: jsonHeadersWithAuth(managerAuth),
  });
  assert.equal(adminUnsubscribe.status, 200);
  const adminUnsubscribePayload = await adminUnsubscribe.json() as { data: { changed: boolean; status: string } };
  assert.equal(adminUnsubscribePayload.data.changed, true);
  assert.equal(adminUnsubscribePayload.data.status, "unsubscribed");

  const revokedConfirm = await fetch(base + "/api/v1/newsletter/confirm", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ token: deliveryMessages[1]?.confirmationToken }),
  });
  assert.equal(revokedConfirm.status, 400);
  const revokedUnsubscribe = await fetch(base + "/api/v1/newsletter/unsubscribe", {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ token: deliveryMessages[1]?.unsubscribeToken }),
  });
  assert.equal(revokedUnsubscribe.status, 400);

  const newsletterAudits = await database.query<{ count: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM admin_audit_logs WHERE resource_type = 'review' AND resource_id = ANY($1::UUID[])",
    [cleanup.reviewIds],
  );
  assert.equal(newsletterAudits.rows[0]?.count, 2);
  const subscriberAudit = await database.query<{ count: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM admin_audit_logs WHERE resource_id = $1 AND resource_type = 'newsletter_subscriber'",
    [subscriberRow.id],
  );
  assert.equal(subscriberAudit.rows[0]?.count, 1);
});
