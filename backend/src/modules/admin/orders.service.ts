import type { Pool, PoolClient, QueryResultRow } from "pg";

import { ApiError } from "../../http/errors.js";

type Database = Pick<Pool, "query" | "connect">;
type ReadDatabase = Pick<Pool, "query">;
type Transaction = Pick<PoolClient, "query" | "release">;

export type AdminOrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";

export type ShipmentInput = {
  courierProvider: string;
  courierConsignmentId?: string | undefined;
  trackingUrl?: string | undefined;
};

export type OrderStatusChangeInput = {
  status: AdminOrderStatus;
  note?: string | undefined;
  shipment?: ShipmentInput | undefined;
};

type OrderRow = QueryResultRow & {
  id: string;
  order_number: string;
  status: AdminOrderStatus;
  payment_status: string;
  payment_method: string;
  currency: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone_e164: string;
  subtotal_paisa: string;
  discount_paisa: string;
  shipping_paisa: string;
  tax_paisa: string;
  total_paisa: string;
  created_at: Date;
};

type LockedOrderRow = QueryResultRow & {
  id: string;
  order_number: string;
  status: AdminOrderStatus;
  payment_status: string;
  payment_method: string;
  total_paisa: string;
};

const allowedTransitions: Record<AdminOrderStatus, readonly AdminOrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

function safeMoney(value: string): number {
  const amount = BigInt(value);
  if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Stored order amount is outside the supported integer range.");
  }
  return Number(amount);
}

function mapSummary(row: OrderRow) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    currency: row.currency,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone_e164,
    subtotalPaisa: safeMoney(row.subtotal_paisa),
    discountPaisa: safeMoney(row.discount_paisa),
    shippingPaisa: safeMoney(row.shipping_paisa),
    taxPaisa: safeMoney(row.tax_paisa),
    totalPaisa: safeMoney(row.total_paisa),
    createdAt: row.created_at,
  };
}

async function inTransaction<T>(
  database: Database,
  callback: (client: Transaction) => Promise<T>,
): Promise<T> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    try {
      const result = await callback(client);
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

export async function listAdminOrders(
  database: ReadDatabase,
  filters: {
    page: number;
    limit: number;
    status?: AdminOrderStatus | undefined;
    search?: string | undefined;
  },
) {
  const status = filters.status ?? null;
  const search = filters.search?.trim() || null;
  const offset = (filters.page - 1) * filters.limit;
  const where =
    "FROM orders o WHERE ($1::order_status IS NULL OR o.status = $1::order_status) " +
    "AND ($2::TEXT IS NULL OR o.order_number ILIKE ('%' || $2 || '%') " +
    "OR o.customer_name ILIKE ('%' || $2 || '%') " +
    "OR COALESCE(o.customer_email, '') ILIKE ('%' || $2 || '%') " +
    "OR o.customer_phone_e164 ILIKE ('%' || $2 || '%'))";

  const [count, result] = await Promise.all([
    database.query<{ total: number } & QueryResultRow>(
      "SELECT COUNT(*)::INT AS total " + where,
      [status, search],
    ),
    database.query<OrderRow & QueryResultRow>(
      "SELECT o.id, o.order_number, o.status::TEXT AS status, " +
      "o.payment_status::TEXT AS payment_status, o.payment_method::TEXT AS payment_method, " +
      "o.currency, o.customer_name, o.customer_email, o.customer_phone_e164, " +
      "o.subtotal_paisa::TEXT AS subtotal_paisa, o.discount_paisa::TEXT AS discount_paisa, " +
      "o.shipping_paisa::TEXT AS shipping_paisa, o.tax_paisa::TEXT AS tax_paisa, " +
      "o.total_paisa::TEXT AS total_paisa, o.created_at, " +
      "COALESCE((SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id = o.id), 0)::INT AS item_count " +
      where + " ORDER BY o.created_at DESC, o.id DESC LIMIT $3 OFFSET $4",
      [status, search, filters.limit, offset],
    ),
  ]);
  const total = count.rows[0]?.total ?? 0;
  return {
    orders: result.rows.map((row) => ({
      ...mapSummary(row),
      itemCount: Number((row as OrderRow & { item_count: number }).item_count),
    })),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      pages: Math.ceil(total / filters.limit),
      hasMore: offset + result.rows.length < total,
    },
  };
}

export async function getAdminOrder(database: ReadDatabase, orderId: string) {
  const result = await database.query<OrderRow & {
    shipping_address_snapshot: unknown;
    customer_note: string | null;
    updated_at: Date;
  } & QueryResultRow>(
    "SELECT id, order_number, status::TEXT AS status, payment_status::TEXT AS payment_status, " +
    "payment_method::TEXT AS payment_method, currency, customer_name, customer_email, customer_phone_e164, " +
    "subtotal_paisa::TEXT AS subtotal_paisa, discount_paisa::TEXT AS discount_paisa, " +
    "shipping_paisa::TEXT AS shipping_paisa, tax_paisa::TEXT AS tax_paisa, total_paisa::TEXT AS total_paisa, " +
    "shipping_address_snapshot, customer_note, created_at, updated_at " +
    "FROM orders WHERE id = $1 LIMIT 1",
    [orderId],
  );
  const order = result.rows[0];
  if (!order) return null;

  const [items, payments, shipments, history] = await Promise.all([
    database.query<{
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
      [orderId],
    ),
    database.query<{
      method: string; status: string; amount_paisa: string; currency: string;
      paid_at: Date | null; provider: string | null; created_at: Date;
    } & QueryResultRow>(
      "SELECT method::TEXT AS method, status::TEXT AS status, amount_paisa::TEXT AS amount_paisa, " +
      "currency, paid_at, provider, created_at FROM payments WHERE order_id = $1 ORDER BY created_at DESC, id DESC",
      [orderId],
    ),
    database.query<{
      courier_provider: string; courier_consignment_id: string | null; tracking_url: string | null;
      status: string; cod_amount_paisa: string; shipped_at: Date | null; delivered_at: Date | null;
    } & QueryResultRow>(
      "SELECT courier_provider, courier_consignment_id, tracking_url, status::TEXT AS status, " +
      "cod_amount_paisa::TEXT AS cod_amount_paisa, shipped_at, delivered_at " +
      "FROM shipments WHERE order_id = $1 ORDER BY created_at DESC, id DESC",
      [orderId],
    ),
    database.query<{
      from_status: string | null; to_status: string; actor_type: string;
      note: string | null; created_at: Date;
    } & QueryResultRow>(
      "SELECT from_status::TEXT AS from_status, to_status::TEXT AS to_status, actor_type, note, created_at " +
      "FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC, id ASC",
      [orderId],
    ),
  ]);

  return {
    order: {
      ...mapSummary(order),
      shippingAddress: order.shipping_address_snapshot,
      customerNote: order.customer_note,
      updatedAt: order.updated_at,
    },
    items: items.rows.map((item) => ({
      sku: item.sku_snapshot,
      nameEn: item.product_name_en_snapshot,
      nameBn: item.product_name_bn_snapshot,
      sizeMl: item.size_ml_snapshot,
      unitPricePaisa: safeMoney(item.unit_price_paisa),
      quantity: item.quantity,
      lineTotalPaisa: safeMoney(item.line_total_paisa),
    })),
    payments: payments.rows.map((payment) => ({
      method: payment.method,
      status: payment.status,
      amountPaisa: safeMoney(payment.amount_paisa),
      currency: payment.currency,
      paidAt: payment.paid_at,
      provider: payment.provider,
      createdAt: payment.created_at,
    })),
    shipments: shipments.rows.map((shipment) => ({
      courierProvider: shipment.courier_provider,
      courierConsignmentId: shipment.courier_consignment_id,
      trackingUrl: shipment.tracking_url,
      status: shipment.status,
      codAmountPaisa: safeMoney(shipment.cod_amount_paisa),
      shippedAt: shipment.shipped_at,
      deliveredAt: shipment.delivered_at,
    })),
    statusHistory: history.rows.map((event) => ({
      fromStatus: event.from_status,
      toStatus: event.to_status,
      actorType: event.actor_type,
      note: event.note,
      changedAt: event.created_at,
    })),
  };
}

async function adjustReservedInventory(
  client: Transaction,
  orderId: string,
  adminId: string,
  mode: "release" | "consume",
): Promise<void> {
  const missing = await client.query<{ count: number } & QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM order_items " +
    "WHERE order_id = $1 AND product_variant_id IS NULL",
    [orderId],
  );
  if ((missing.rows[0]?.count ?? 0) > 0) {
    throw new ApiError(409, "ORDER_INVENTORY_REFERENCE_MISSING", "An order item no longer references its reserved inventory variant.");
  }

  const variants = await client.query<{ variant_id: string; quantity: number } & QueryResultRow>(
    "SELECT product_variant_id AS variant_id, SUM(quantity)::INT AS quantity " +
    "FROM order_items WHERE order_id = $1 GROUP BY product_variant_id ORDER BY product_variant_id",
    [orderId],
  );
  if (variants.rows.length === 0) {
    throw new ApiError(409, "ORDER_INVENTORY_ITEMS_MISSING", "The order has no inventory items to process.");
  }

  for (const item of variants.rows) {
    const updated = mode === "release"
      ? await client.query(
          "UPDATE product_variants SET stock_reserved = stock_reserved - $1, updated_at = NOW() " +
          "WHERE id = $2 AND stock_reserved >= $1 RETURNING id",
          [item.quantity, item.variant_id],
        )
      : await client.query(
          "UPDATE product_variants SET stock_on_hand = stock_on_hand - $1, " +
          "stock_reserved = stock_reserved - $1, updated_at = NOW() " +
          "WHERE id = $2 AND stock_reserved >= $1 AND stock_on_hand >= $1 RETURNING id",
          [item.quantity, item.variant_id],
        );
    if (updated.rowCount !== 1) {
      throw new ApiError(
        409,
        mode === "release" ? "ORDER_RESERVATION_MISMATCH" : "ORDER_STOCK_CONSUMPTION_MISMATCH",
        "The inventory reservation does not match the order quantity. No order change was saved.",
      );
    }

    await client.query(
      "INSERT INTO inventory_movements " +
      "(product_variant_id, movement_type, quantity_delta, reference_type, reference_id, note, created_by_admin_id) " +
      "VALUES ($1, $2, $3, 'order', $4, $5, $6)",
      [
        item.variant_id,
        mode === "release" ? "released" : "sold",
        mode === "release" ? item.quantity : -item.quantity,
        orderId,
        mode === "release" ? "Released after order cancellation" : "Consumed when order was delivered",
        adminId,
      ],
    );
  }
}

export async function changeAdminOrderStatus(
  database: Database,
  adminId: string,
  orderId: string,
  input: OrderStatusChangeInput,
) {
  return inTransaction(database, async (client) => {
    const result = await client.query<LockedOrderRow>(
      "SELECT id, order_number, status::TEXT AS status, payment_status::TEXT AS payment_status, " +
      "payment_method::TEXT AS payment_method, total_paisa::TEXT AS total_paisa " +
      "FROM orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    const order = result.rows[0];
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "The order was not found.");
    if (!allowedTransitions[order.status].includes(input.status)) {
      throw new ApiError(409, "ORDER_STATUS_TRANSITION_INVALID", "This order status transition is not allowed.");
    }
    if ((input.status === "cancelled" || input.status === "returned") && !input.note?.trim()) {
      throw new ApiError(400, "ORDER_STATUS_NOTE_REQUIRED", "A reason is required for cancellation or return.");
    }
    if (input.status === "cancelled" && ["authorized", "paid", "partially_refunded"].includes(order.payment_status)) {
      throw new ApiError(409, "PAYMENT_REFUND_REQUIRED", "A paid or authorized order must use the refund workflow before cancellation.");
    }
    if (input.status === "shipped" && !input.shipment) {
      throw new ApiError(400, "SHIPMENT_DETAILS_REQUIRED", "Courier details are required before an order can be marked shipped.");
    }

    if (input.status === "cancelled") {
      await adjustReservedInventory(client, orderId, adminId, "release");
    }
    if (input.status === "delivered") {
      await adjustReservedInventory(client, orderId, adminId, "consume");
      const shipment = await client.query(
        "UPDATE shipments SET status = 'delivered', delivered_at = NOW(), updated_at = NOW() " +
        "WHERE order_id = $1 AND status NOT IN ('returned', 'failed') RETURNING id",
        [orderId],
      );
      if (shipment.rowCount === 0) {
        throw new ApiError(409, "ORDER_SHIPMENT_MISSING", "The shipped order has no active shipment record.");
      }
    }
    if (input.status === "shipped" && input.shipment) {
      const codAmount = order.payment_method === "cod" && order.payment_status !== "paid"
        ? order.total_paisa
        : "0";
      await client.query(
        "INSERT INTO shipments " +
        "(order_id, courier_provider, courier_consignment_id, tracking_url, status, cod_amount_paisa, shipped_at) " +
        "VALUES ($1, $2, $3, $4, 'picked_up', $5, NOW())",
        [
          orderId,
          input.shipment.courierProvider.trim(),
          input.shipment.courierConsignmentId ?? null,
          input.shipment.trackingUrl ?? null,
          codAmount,
        ],
      );
    }
    if (input.status === "returned") {
      await client.query(
        "UPDATE shipments SET status = 'returned', updated_at = NOW() WHERE order_id = $1",
        [orderId],
      );
    }

    await client.query(
      "UPDATE orders SET status = $1::order_status, updated_at = NOW() WHERE id = $2",
      [input.status, orderId],
    );
    await client.query(
      "INSERT INTO order_status_history " +
      "(order_id, from_status, to_status, actor_type, changed_by_admin_id, note) " +
      "VALUES ($1, $2::order_status, $3::order_status, 'admin', $4, $5)",
      [orderId, order.status, input.status, adminId, input.note?.trim() ?? null],
    );
    await client.query(
      "INSERT INTO admin_audit_logs " +
      "(admin_user_id, action, resource_type, resource_id, changes) " +
      "VALUES ($1, 'order_status_changed', 'order', $2, $3::JSONB)",
      [adminId, orderId, JSON.stringify({
        fromStatus: order.status,
        toStatus: input.status,
        note: input.note?.trim() ?? null,
        shipment: input.shipment ?? null,
      })],
    );

    return { orderId, orderNumber: order.order_number, status: input.status };
  });
}

export async function markCodPaymentCollected(
  database: Database,
  adminId: string,
  orderId: string,
  note: string,
) {
  return inTransaction(database, async (client) => {
    const result = await client.query<LockedOrderRow>(
      "SELECT id, order_number, status::TEXT AS status, payment_status::TEXT AS payment_status, " +
      "payment_method::TEXT AS payment_method, total_paisa::TEXT AS total_paisa " +
      "FROM orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    const order = result.rows[0];
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "The order was not found.");
    if (order.payment_method !== "cod") {
      throw new ApiError(409, "ORDER_NOT_COD", "This order is not a cash-on-delivery order.");
    }
    if (order.status !== "delivered" || order.payment_status !== "pending") {
      throw new ApiError(409, "COD_PAYMENT_NOT_COLLECTIBLE", "COD can be marked collected only once after delivery.");
    }

    const payment = await client.query(
      "UPDATE payments SET status = 'paid', paid_at = NOW(), updated_at = NOW() " +
      "WHERE order_id = $1 AND method = 'cod' AND status = 'pending' RETURNING id",
      [orderId],
    );
    if (payment.rowCount !== 1) {
      throw new ApiError(409, "COD_PAYMENT_RECORD_MISSING", "The pending COD payment record was not found.");
    }

    await client.query(
      "UPDATE orders SET payment_status = 'paid', updated_at = NOW() WHERE id = $1",
      [orderId],
    );
    await client.query(
      "UPDATE shipments SET cod_amount_paisa = 0, updated_at = NOW() WHERE order_id = $1",
      [orderId],
    );
    await client.query(
      "INSERT INTO admin_audit_logs " +
      "(admin_user_id, action, resource_type, resource_id, changes) " +
      "VALUES ($1, 'cod_payment_collected', 'order', $2, $3::JSONB)",
      [adminId, orderId, JSON.stringify({ amountPaisa: safeMoney(order.total_paisa), note: note.trim() })],
    );

    return { orderId, orderNumber: order.order_number, paymentStatus: "paid" as const };
  });
}
