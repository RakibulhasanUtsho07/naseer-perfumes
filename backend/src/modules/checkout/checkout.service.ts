import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient, QueryResultRow } from "pg";
import { z } from "zod";

import { ApiError, badRequest } from "../../http/errors.js";
import type { AppConfig } from "../../config/env.js";
import { hashOpaqueToken, keyedHash } from "../auth/auth.security.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

const checkoutSettingsSchema = z.object({
  shippingFeePaisa: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  taxRateBps: z.number().int().min(0).max(10_000),
  codEnabled: z.boolean(),
}).strict();

export type CheckoutInput = {
  customerName: string;
  email?: string | undefined;
  phone: string;
  shippingAddress: {
    recipientName: string;
    addressLine1: string;
    addressLine2?: string | undefined;
    area?: string | undefined;
    city: string;
    district: string;
    postalCode?: string | undefined;
    countryCode: "BD";
  };
  paymentMethod: "cod" | "bkash" | "nagad" | "rocket" | "card";
  couponCode?: string | undefined;
  customerNote?: string | undefined;
};

type CartLine = QueryResultRow & {
  variant_id: string;
  product_id: string;
  sku: string;
  product_slug: string;
  product_name_en: string;
  product_name_bn: string | null;
  product_status: string;
  product_deleted_at: Date | null;
  variant_active: boolean;
  size_ml: number | null;
  price_paisa: string;
  quantity: number;
  stock_on_hand: number;
  stock_reserved: number;
};

type CheckoutResponse = {
  orderId: string;
  orderNumber: string;
  currency: "BDT";
  subtotalPaisa: number;
  discountPaisa: number;
  shippingPaisa: number;
  taxPaisa: number;
  totalPaisa: number;
  paymentMethod: "cod";
  paymentStatus: "pending";
  orderStatus: "pending";
  itemCount: number;
};

function safeMoney(value: bigint): number {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Order amount is outside the supported integer range.");
  }
  return Number(value);
}

function normalizePhone(value: string): string {
  const phone = value.trim().startsWith("01")
    ? "+880" + value.trim().slice(1)
    : value.trim();
  if (!/^\+8801[3-9]\d{8}$/.test(phone)) {
    throw badRequest("Enter a valid Bangladeshi mobile number.");
  }
  return phone;
}

function hashRequest(input: CheckoutInput): string {
  return createHash("sha256").update(JSON.stringify(input), "utf8").digest("hex");
}

function createOrderAccessToken(
  secret: string,
  cartTokenHash: string,
  orderId: string,
): string {
  return keyedHash(secret, "guest-order-access", cartTokenHash + ":" + orderId);
}

function parseSettings(value: unknown) {
  const result = checkoutSettingsSchema.safeParse(value);
  if (!result.success) {
    throw new ApiError(
      503,
      "CHECKOUT_CONFIGURATION_INCOMPLETE",
      "Shipping, tax and payment settings have not been configured by the store.",
    );
  }
  return result.data;
}

async function applyCoupon(
  client: Transaction,
  input: {
    code: string;
    subtotal: bigint;
    customerId: string | null;
    phone: string;
  },
): Promise<{ id: string; discount: bigint } | null> {
  const result = await client.query<{
    id: string;
    discount_type: "percentage" | "fixed_paisa";
    discount_value: string;
    minimum_order_paisa: string;
    maximum_discount_paisa: string | null;
    maximum_uses: number | null;
    per_customer_limit: number;
    total_uses: number;
  } & QueryResultRow>(
    "SELECT id, discount_type, discount_value::TEXT AS discount_value, " +
    "minimum_order_paisa::TEXT AS minimum_order_paisa, " +
    "maximum_discount_paisa::TEXT AS maximum_discount_paisa, maximum_uses, " +
    "per_customer_limit, total_uses " +
    "FROM coupons WHERE UPPER(code) = $1 AND is_active = TRUE " +
    "AND starts_at <= NOW() AND expires_at > NOW() LIMIT 1 FOR UPDATE",
    [input.code],
  );

  const coupon = result.rows[0];
  if (!coupon) throw new ApiError(400, "COUPON_INVALID", "This discount code is not valid.");
  if (coupon.maximum_uses !== null && coupon.total_uses >= coupon.maximum_uses) {
    throw new ApiError(409, "COUPON_USAGE_LIMIT_REACHED", "This discount code has reached its usage limit.");
  }

  const minimum = BigInt(coupon.minimum_order_paisa);
  if (input.subtotal < minimum) {
    throw new ApiError(400, "COUPON_MINIMUM_NOT_MET", "The order does not meet the minimum value for this code.");
  }

  const previousUses = await client.query<{ used: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS used " +
    "FROM coupon_redemptions redemptions " +
    "JOIN orders existing_orders ON existing_orders.id = redemptions.order_id " +
    "WHERE redemptions.coupon_id = $1 AND " +
    "(($2::UUID IS NOT NULL AND (redemptions.customer_id = $2 OR existing_orders.customer_phone_e164 = $3)) OR " +
    "($2::UUID IS NULL AND existing_orders.customer_phone_e164 = $3))",
    [coupon.id, input.customerId, input.phone],
  );
  if ((previousUses.rows[0]?.used ?? 0) >= coupon.per_customer_limit) {
    throw new ApiError(409, "COUPON_CUSTOMER_LIMIT_REACHED", "This discount code has already been used the maximum number of times.");
  }

  let discount = coupon.discount_type === "percentage"
    ? (input.subtotal * BigInt(coupon.discount_value)) / 100n
    : BigInt(coupon.discount_value);
  if (coupon.maximum_discount_paisa !== null) {
    const maximum = BigInt(coupon.maximum_discount_paisa);
    if (discount > maximum) discount = maximum;
  }
  if (discount > input.subtotal) discount = input.subtotal;

  return { id: coupon.id, discount };
}

export async function createGuestCheckoutOrder(
  database: Database,
  config: AppConfig,
  cartToken: string | undefined,
  idempotencyKey: string | undefined,
  customerId: string | null,
  input: CheckoutInput,
): Promise<{ data: CheckoutResponse; orderToken: string; replayed: boolean }> {
  if (!cartToken || !/^[A-Za-z0-9_-]{43}$/.test(cartToken)) {
    throw new ApiError(401, "CART_TOKEN_REQUIRED", "A valid guest cart token is required.");
  }
  if (!idempotencyKey || !/^[A-Za-z0-9._:-]{8,120}$/.test(idempotencyKey)) {
    throw badRequest("Provide a valid Idempotency-Key header (8–120 characters).");
  }

  if (input.paymentMethod !== "cod") {
    throw new ApiError(503, "PAYMENT_PROVIDER_NOT_CONFIGURED", "The selected payment provider has not been configured.");
  }

  const phone = normalizePhone(input.phone);
  const email = input.email?.trim().toLowerCase() || null;
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw badRequest("Enter a valid email address.");
  }

  const tokenHash = hashOpaqueToken(cartToken);
  const scopedIdempotencyKey = keyedHash(
    config.OTP_HASH_SECRET,
    "checkout-idempotency",
    tokenHash + ":" + idempotencyKey,
  );
  const requestHash = hashRequest(input);

  const outcome = await (async () => {
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      try {
        await client.query(
          "INSERT INTO idempotency_keys (key, scope, request_hash, expires_at) " +
          "VALUES ($1, 'guest_checkout', $2, NOW() + INTERVAL '365 days') " +
          "ON CONFLICT (key) DO NOTHING",
          [scopedIdempotencyKey, requestHash],
        );

        const keyResult = await client.query<{
          scope: string;
          request_hash: string;
          response_status: number | null;
          response_body: CheckoutResponse | null;
        } & QueryResultRow>(
          "SELECT scope, request_hash, response_status, response_body " +
          "FROM idempotency_keys WHERE key = $1 FOR UPDATE",
          [scopedIdempotencyKey],
        );
        const keyRow = keyResult.rows[0];
        if (!keyRow || keyRow.scope !== "guest_checkout") {
          throw new Error("Checkout idempotency record could not be loaded.");
        }
        if (keyRow.request_hash !== requestHash) {
          throw new ApiError(409, "IDEMPOTENCY_KEY_REUSED", "This idempotency key was already used with a different checkout request.");
        }
        if (keyRow.response_body !== null) {
          await client.query("COMMIT");
          const replayData = keyRow.response_body;
          return {
            data: replayData,
            orderToken: createOrderAccessToken(config.OTP_HASH_SECRET, tokenHash, replayData.orderId),
            replayed: true,
          };
        }
        if (keyRow.response_status !== null) {
          throw new ApiError(409, "CHECKOUT_ALREADY_PROCESSING", "This checkout request is already being processed.");
        }

        const cartResult = await client.query<{ id: string } & QueryResultRow>(
          "SELECT id FROM carts WHERE guest_token_hash = $1 AND expires_at > NOW() FOR UPDATE",
          [tokenHash],
        );
        const cart = cartResult.rows[0];
        if (!cart) throw new ApiError(401, "CART_NOT_FOUND_OR_EXPIRED", "The shopping cart is no longer available.");

        const settingsResult = await client.query<{ value: unknown } & QueryResultRow>(
          "SELECT value FROM site_settings WHERE key = 'checkout_config' LIMIT 1",
        );
        const settings = parseSettings(settingsResult.rows[0]?.value);
        if (!settings.codEnabled) {
          throw new ApiError(503, "COD_NOT_CONFIGURED", "Cash on delivery is not currently enabled.");
        }

        const lines = await client.query<CartLine>(
          "SELECT pv.id AS variant_id, p.id AS product_id, pv.sku, p.slug AS product_slug, " +
          "p.name_en AS product_name_en, p.name_bn AS product_name_bn, p.status AS product_status, " +
          "p.deleted_at AS product_deleted_at, pv.is_active AS variant_active, pv.size_ml, " +
          "pv.price_paisa::TEXT AS price_paisa, ci.quantity, pv.stock_on_hand, pv.stock_reserved " +
          "FROM cart_items ci " +
          "JOIN product_variants pv ON pv.id = ci.product_variant_id " +
          "JOIN products p ON p.id = pv.product_id " +
          "WHERE ci.cart_id = $1 ORDER BY pv.id ASC FOR UPDATE OF ci, pv, p",
          [cart.id],
        );
        if (lines.rows.length === 0) throw new ApiError(400, "CART_EMPTY", "Add at least one item before checkout.");

        let subtotal = 0n;
        for (const line of lines.rows) {
          if (line.product_status !== "published" || line.product_deleted_at !== null || !line.variant_active) {
            throw new ApiError(409, "CART_ITEM_UNAVAILABLE", "One or more cart items are no longer available.");
          }
          // Re-read after the row lock in a new statement snapshot. This catches
          // stock reserved by another checkout while this transaction waited.
          const currentStock = await client.query<{
            stock_on_hand: number;
            stock_reserved: number;
          } & QueryResultRow>(
            "SELECT stock_on_hand, stock_reserved FROM product_variants WHERE id = $1",
            [line.variant_id],
          );
          const stock = currentStock.rows[0];
          if (!stock) {
            throw new ApiError(409, "CART_ITEM_UNAVAILABLE", "One or more cart items are no longer available.");
          }
          const available = stock.stock_on_hand - stock.stock_reserved;
          if (available < line.quantity) {
            throw new ApiError(409, "INSUFFICIENT_STOCK", "One or more cart items no longer have the requested quantity.", {
              sku: line.sku,
              availableQuantity: available,
            });
          }
          subtotal += BigInt(line.price_paisa) * BigInt(line.quantity);
        }
        safeMoney(subtotal);

        let coupon: { id: string; discount: bigint } | null = null;
        if (input.couponCode) {
          coupon = await applyCoupon(client, {
            code: input.couponCode.trim().toUpperCase(),
            subtotal,
            customerId,
            phone,
          });
        }

        const discount = coupon?.discount ?? 0n;
        const shipping = BigInt(settings.shippingFeePaisa);
        const taxable = subtotal - discount;
        const tax = (taxable * BigInt(settings.taxRateBps)) / 10_000n;
        const total = taxable + shipping + tax;
        safeMoney(total);

        const orderNumber = "NP-" +
          new Date().toISOString().slice(0, 10).replaceAll("-", "") +
          "-" + randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();

        const orderResult = await client.query<{ id: string } & QueryResultRow>(
          "INSERT INTO orders (" +
          "order_number, customer_id, status, payment_status, payment_method, currency, " +
          "customer_name, customer_email, customer_phone_e164, shipping_address_snapshot, " +
          "subtotal_paisa, discount_paisa, shipping_paisa, tax_paisa, total_paisa, coupon_id, idempotency_key, " +
          "guest_access_token_hash, customer_note" +
          ") VALUES (" +
          "$1, $2, 'pending', 'pending', 'cod', 'BDT', $3, $4, $5, $6::JSONB, " +
          "$7, $8, $9, $10, $11, $12, $13, $14, $15" +
          ") RETURNING id",
          [
            orderNumber,
            customerId,
            input.customerName.trim(),
            email,
            phone,
            JSON.stringify({ ...input.shippingAddress, phone }),
            safeMoney(subtotal),
            safeMoney(discount),
            settings.shippingFeePaisa,
            safeMoney(tax),
            safeMoney(total),
            coupon?.id ?? null,
            scopedIdempotencyKey,
            null,
            input.customerNote?.trim() ?? null,
          ],
        );
        const orderId = orderResult.rows[0]?.id;
        if (!orderId) throw new Error("Database did not return the created order.");
        await client.query(
          "INSERT INTO order_status_history " +
          "(order_id, from_status, to_status, actor_type, note) " +
          "VALUES ($1, NULL, 'pending', 'system', 'Order created at checkout')",
          [orderId],
        );
        const orderToken = createOrderAccessToken(config.OTP_HASH_SECRET, tokenHash, orderId);
        await client.query(
          "UPDATE orders SET guest_access_token_hash = $1 WHERE id = $2",
          [hashOpaqueToken(orderToken), orderId],
        );

        for (const line of lines.rows) {
          const lineTotal = BigInt(line.price_paisa) * BigInt(line.quantity);
          await client.query(
            "INSERT INTO order_items (" +
            "order_id, product_id, product_variant_id, sku_snapshot, product_name_en_snapshot, " +
            "product_name_bn_snapshot, size_ml_snapshot, unit_price_paisa, quantity, line_total_paisa" +
            ") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
            [
              orderId,
              line.product_id,
              line.variant_id,
              line.sku,
              line.product_name_en,
              line.product_name_bn,
              line.size_ml,
              line.price_paisa,
              line.quantity,
              safeMoney(lineTotal),
            ],
          );

          await client.query(
            "UPDATE product_variants SET stock_reserved = stock_reserved + $1, updated_at = NOW() WHERE id = $2",
            [line.quantity, line.variant_id],
          );
          await client.query(
            "INSERT INTO inventory_movements (" +
            "product_variant_id, movement_type, quantity_delta, reference_type, reference_id, note" +
            ") VALUES ($1, 'reserved', $2, 'order', $3, 'Reserved at checkout')",
            [line.variant_id, -line.quantity, orderId],
          );
        }

        await client.query(
          "INSERT INTO payments (order_id, method, status, amount_paisa, currency, idempotency_key) " +
          "VALUES ($1, 'cod', 'pending', $2, 'BDT', $3)",
          [orderId, safeMoney(total), scopedIdempotencyKey],
        );

        if (coupon) {
          await client.query("UPDATE coupons SET total_uses = total_uses + 1 WHERE id = $1", [coupon.id]);
          await client.query(
            "INSERT INTO coupon_redemptions (coupon_id, order_id, customer_id) VALUES ($1, $2, $3)",
            [coupon.id, orderId, customerId],
          );
        }

        await client.query("DELETE FROM cart_items WHERE cart_id = $1", [cart.id]);
        await client.query("UPDATE carts SET expires_at = NOW(), updated_at = NOW() WHERE id = $1", [cart.id]);

        const responseData: CheckoutResponse = {
          orderId,
          orderNumber,
          currency: "BDT",
          subtotalPaisa: safeMoney(subtotal),
          discountPaisa: safeMoney(discount),
          shippingPaisa: safeMoney(shipping),
          taxPaisa: safeMoney(tax),
          totalPaisa: safeMoney(total),
          paymentMethod: "cod",
          paymentStatus: "pending",
          orderStatus: "pending",
          itemCount: lines.rows.reduce((sum, line) => sum + line.quantity, 0),
        };

        await client.query(
          "UPDATE idempotency_keys SET response_status = 201, response_body = $1::JSONB WHERE key = $2",
          [JSON.stringify(responseData), scopedIdempotencyKey],
        );
        await client.query("COMMIT");

        return {
          data: responseData,
          orderToken: createOrderAccessToken(config.OTP_HASH_SECRET, tokenHash, orderId),
          replayed: false,
        };
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    } finally {
      client.release();
    }
  })();

  return outcome;
}

export async function getGuestOrder(
  database: Pick<Pool, "query">,
  orderNumber: string,
  orderToken: string | undefined,
) {
  if (!orderToken || !/^[a-f0-9]{64}$/.test(orderToken)) {
    throw new ApiError(401, "ORDER_TOKEN_REQUIRED", "A valid order access token is required.");
  }
  const result = await database.query<{
    id: string;
    order_number: string;
    status: string;
    payment_status: string;
    payment_method: string;
    currency: string;
    subtotal_paisa: string;
    discount_paisa: string;
    shipping_paisa: string;
    tax_paisa: string;
    total_paisa: string;
    created_at: Date;
  } & QueryResultRow>(
    "SELECT id, order_number, status, payment_status, payment_method, currency, " +
    "subtotal_paisa::TEXT AS subtotal_paisa, discount_paisa::TEXT AS discount_paisa, " +
    "shipping_paisa::TEXT AS shipping_paisa, tax_paisa::TEXT AS tax_paisa, " +
    "total_paisa::TEXT AS total_paisa, created_at " +
    "FROM orders WHERE order_number = $1 AND guest_access_token_hash = $2 LIMIT 1",
    [orderNumber, hashOpaqueToken(orderToken)],
  );
  const order = result.rows[0];
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "This order could not be found.");

  const items = await database.query<{
    sku_snapshot: string;
    product_name_en_snapshot: string;
    product_name_bn_snapshot: string | null;
    size_ml_snapshot: string | null;
    unit_price_paisa: string;
    quantity: number;
    line_total_paisa: string;
  } & QueryResultRow>(
    "SELECT sku_snapshot, product_name_en_snapshot, product_name_bn_snapshot, " +
    "size_ml_snapshot::TEXT AS size_ml_snapshot, unit_price_paisa::TEXT AS unit_price_paisa, " +
    "quantity, line_total_paisa::TEXT AS line_total_paisa " +
    "FROM order_items WHERE order_id = $1 ORDER BY id",
    [order.id],
  );

  return {
    order: {
      id: order.id,
      orderNumber: order.order_number,
      status: order.status,
      paymentStatus: order.payment_status,
      paymentMethod: order.payment_method,
      currency: order.currency,
      subtotalPaisa: safeMoney(BigInt(order.subtotal_paisa)),
      discountPaisa: safeMoney(BigInt(order.discount_paisa)),
      shippingPaisa: safeMoney(BigInt(order.shipping_paisa)),
      taxPaisa: safeMoney(BigInt(order.tax_paisa)),
      totalPaisa: safeMoney(BigInt(order.total_paisa)),
      createdAt: order.created_at,
    },
    items: items.rows.map((item) => ({
      sku: item.sku_snapshot,
      nameEn: item.product_name_en_snapshot,
      nameBn: item.product_name_bn_snapshot,
      sizeMl: item.size_ml_snapshot,
      unitPricePaisa: safeMoney(BigInt(item.unit_price_paisa)),
      quantity: item.quantity,
      lineTotalPaisa: safeMoney(BigInt(item.line_total_paisa)),
    })),
  };
}
