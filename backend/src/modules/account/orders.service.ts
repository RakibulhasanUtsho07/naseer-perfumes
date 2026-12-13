import type { Pool, QueryResultRow } from "pg";

type ReadDatabase = Pick<Pool, "query">;

type OrderListRow = QueryResultRow & {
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
  item_count: number;
  created_at: Date;
};

type OrderDetailRow = QueryResultRow & {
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
  shipping_address_snapshot: unknown;
  customer_note: string | null;
  created_at: Date;
  updated_at: Date;
};

function safeMoney(value: string): number {
  const amount = BigInt(value);
  if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Stored order amount is outside the supported integer range.");
  }
  return Number(amount);
}

function summary(row: OrderListRow | OrderDetailRow) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    currency: row.currency,
    subtotalPaisa: safeMoney(row.subtotal_paisa),
    discountPaisa: safeMoney(row.discount_paisa),
    shippingPaisa: safeMoney(row.shipping_paisa),
    taxPaisa: safeMoney(row.tax_paisa),
    totalPaisa: safeMoney(row.total_paisa),
    createdAt: row.created_at,
  };
}

export async function listCustomerOrders(
  database: ReadDatabase,
  customerId: string,
  pagination: { page: number; limit: number },
) {
  const offset = (pagination.page - 1) * pagination.limit;
  const result = await database.query<OrderListRow>(
    "SELECT orders.id, orders.order_number, orders.status::TEXT AS status, " +
    "orders.payment_status::TEXT AS payment_status, orders.payment_method::TEXT AS payment_method, " +
    "orders.currency, orders.subtotal_paisa::TEXT AS subtotal_paisa, " +
    "orders.discount_paisa::TEXT AS discount_paisa, orders.shipping_paisa::TEXT AS shipping_paisa, " +
    "orders.tax_paisa::TEXT AS tax_paisa, orders.total_paisa::TEXT AS total_paisa, " +
    "COALESCE((SELECT SUM(items.quantity) FROM order_items items WHERE items.order_id = orders.id), 0)::INT AS item_count, " +
    "orders.created_at " +
    "FROM orders WHERE orders.customer_id = $1 " +
    "ORDER BY orders.created_at DESC, orders.id DESC LIMIT $2 OFFSET $3",
    [customerId, pagination.limit + 1, offset],
  );
  const hasMore = result.rows.length > pagination.limit;
  const orders = result.rows.slice(0, pagination.limit).map((row) => ({
    ...summary(row),
    itemCount: row.item_count,
  }));
  return {
    orders,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      hasMore,
    },
  };
}

export async function getCustomerOrder(
  database: ReadDatabase,
  customerId: string,
  orderNumber: string,
) {
  const result = await database.query<OrderDetailRow>(
    "SELECT id, order_number, status::TEXT AS status, payment_status::TEXT AS payment_status, " +
    "payment_method::TEXT AS payment_method, currency, " +
    "subtotal_paisa::TEXT AS subtotal_paisa, discount_paisa::TEXT AS discount_paisa, " +
    "shipping_paisa::TEXT AS shipping_paisa, tax_paisa::TEXT AS tax_paisa, " +
    "total_paisa::TEXT AS total_paisa, shipping_address_snapshot, customer_note, created_at, updated_at " +
    "FROM orders WHERE customer_id = $1 AND order_number = $2 LIMIT 1",
    [customerId, orderNumber],
  );
  const order = result.rows[0];
  if (!order) return null;

  const [items, payments, shipments, statusHistory] = await Promise.all([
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
      [order.id],
    ),
    database.query<{
      method: string;
      status: string;
      amount_paisa: string;
      currency: string;
      paid_at: Date | null;
      created_at: Date;
    } & QueryResultRow>(
      "SELECT method::TEXT AS method, status::TEXT AS status, amount_paisa::TEXT AS amount_paisa, " +
      "currency, paid_at, created_at FROM payments WHERE order_id = $1 ORDER BY created_at DESC, id DESC",
      [order.id],
    ),
    database.query<{
      courier_provider: string;
      tracking_url: string | null;
      status: string;
      shipped_at: Date | null;
      delivered_at: Date | null;
      created_at: Date;
    } & QueryResultRow>(
      "SELECT courier_provider, tracking_url, status::TEXT AS status, shipped_at, delivered_at, created_at " +
      "FROM shipments WHERE order_id = $1 ORDER BY created_at DESC, id DESC",
      [order.id],
    ),
    database.query<{
      from_status: string | null;
      to_status: string;
      actor_type: string;
      note: string | null;
      created_at: Date;
    } & QueryResultRow>(
      "SELECT from_status::TEXT AS from_status, to_status::TEXT AS to_status, actor_type, note, created_at " +
      "FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC, id ASC",
      [order.id],
    ),
  ]);

  return {
    order: {
      ...summary(order),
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
      createdAt: payment.created_at,
    })),
    statusHistory: statusHistory.rows.map((event) => ({
      fromStatus: event.from_status,
      toStatus: event.to_status,
      actorType: event.actor_type,
      changedAt: event.created_at,
    })),
    shipments: shipments.rows.map((shipment) => ({
      courier: shipment.courier_provider,
      trackingUrl: shipment.tracking_url,
      status: shipment.status,
      shippedAt: shipment.shipped_at,
      deliveredAt: shipment.delivered_at,
      createdAt: shipment.created_at,
    })),
  };
}
