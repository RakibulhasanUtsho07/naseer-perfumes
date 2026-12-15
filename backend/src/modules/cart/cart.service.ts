import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient, QueryResultRow } from "pg";

import { ApiError, badRequest, notFound } from "../../http/errors.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;
type CartRow = QueryResultRow & { id: string };
type VariantRow = QueryResultRow & { id: string; stock_available: number };
type CartItemRow = QueryResultRow & {
  id: string;
  variant_id: string;
  sku: string;
  product_slug: string;
  product_name_en: string;
  product_name_bn: string | null;
  size_ml: number | null;
  price_paisa: string;
  quantity: number;
  stock_available: number;
  product_available: boolean;
  image_url: string | null;
  image_alt_en: string | null;
};

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CART_TTL_DAYS = 30;
const MAX_QUANTITY = 99;

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function validToken(token: string | undefined): string {
  if (!token || !TOKEN_PATTERN.test(token)) {
    throw new ApiError(401, "CART_TOKEN_REQUIRED", "A valid cart token is required.");
  }
  return hashToken(token);
}

function money(value: string | bigint): number {
  const amount = BigInt(value);
  if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Cart amount is outside the supported integer range.");
  }
  return Number(amount);
}

async function transaction<T>(database: Database, callback: (client: Transaction) => Promise<T>): Promise<T> {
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

async function lockCart(client: Transaction, tokenHash: string): Promise<string> {
  const result = await client.query<CartRow>(`
    SELECT id FROM carts
    WHERE guest_token_hash = $1 AND expires_at > NOW()
    FOR UPDATE
  `, [tokenHash]);
  const cart = result.rows[0];
  if (!cart) throw new ApiError(401, "CART_NOT_FOUND_OR_EXPIRED", "This shopping cart is no longer available.");
  return cart.id;
}

async function readCart(database: Pick<Pool, "query">, cartId: string) {
  const result = await database.query<CartItemRow>(`
    SELECT
      ci.id,
      pv.id AS variant_id,
      pv.sku,
      p.slug AS product_slug,
      p.name_en AS product_name_en,
      p.name_bn AS product_name_bn,
      pv.size_ml,
      pv.price_paisa::TEXT AS price_paisa,
      ci.quantity,
      (pv.stock_on_hand - pv.stock_reserved)::INT AS stock_available,
      (pv.is_active AND p.status = 'published' AND p.deleted_at IS NULL) AS product_available,
      m.url AS image_url,
      m.alt_text_en AS image_alt_en
    FROM cart_items ci
    JOIN product_variants pv ON pv.id = ci.product_variant_id
    JOIN products p ON p.id = pv.product_id
    LEFT JOIN LATERAL (
      SELECT url, alt_text_en
      FROM product_media
      WHERE product_id = p.id AND asset_kind = 'image' AND is_active = TRUE
      ORDER BY is_primary DESC, position
      LIMIT 1
    ) m ON TRUE
    WHERE ci.cart_id = $1
    ORDER BY ci.created_at, ci.id
  `, [cartId]);

  let subtotal = 0n;
  const items = result.rows.map((row) => {
    const unit = BigInt(row.price_paisa);
    const line = unit * BigInt(row.quantity);
    subtotal += line;
    return {
      id: row.id,
      variantId: row.variant_id,
      sku: row.sku,
      product: { slug: row.product_slug, nameEn: row.product_name_en, nameBn: row.product_name_bn },
      sizeMl: row.size_ml,
      unitPricePaisa: money(unit),
      quantity: row.quantity,
      lineTotalPaisa: money(line),
      stockAvailable: row.stock_available,
      isAvailable: row.product_available && row.stock_available >= row.quantity,
      image: row.image_url ? { url: row.image_url, altEn: row.image_alt_en } : null,
    };
  });

  return { items, subtotalPaisa: money(subtotal) };
}

export async function createGuestCart(database: Database) {
  const token = randomBytes(32).toString("base64url");
  const result = await database.query<CartRow>(`
    INSERT INTO carts (guest_token_hash, currency, expires_at)
    VALUES ($1, 'BDT', NOW() + ($2::INT * INTERVAL '1 day'))
    RETURNING id
  `, [hashToken(token), CART_TTL_DAYS]);
  const cart = result.rows[0];
  if (!cart) throw new Error("Database did not return the new cart.");
  return { cartId: cart.id, cartToken: token, expiresInDays: CART_TTL_DAYS };
}

export async function getGuestCart(database: Database, token: string | undefined) {
  const tokenHash = validToken(token);
  const result = await database.query<CartRow>(
    "SELECT id FROM carts WHERE guest_token_hash = $1 AND expires_at > NOW()",
    [tokenHash],
  );
  const cart = result.rows[0];
  if (!cart) throw new ApiError(401, "CART_NOT_FOUND_OR_EXPIRED", "This shopping cart is no longer available.");
  return { cartId: cart.id, currency: "BDT" as const, ...(await readCart(database, cart.id)) };
}

export async function addGuestCartItem(
  database: Database,
  token: string | undefined,
  input: { variantId: string; quantity: number },
) {
  const tokenHash = validToken(token);
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > MAX_QUANTITY) {
    throw badRequest("Quantity must be between 1 and 99.");
  }

  const cartId = await transaction(database, async (client) => {
    const id = await lockCart(client, tokenHash);
    const variantResult = await client.query<VariantRow>(`
      SELECT pv.id, (pv.stock_on_hand - pv.stock_reserved)::INT AS stock_available
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      WHERE pv.id = $1 AND pv.is_active = TRUE
        AND p.status = 'published' AND p.deleted_at IS NULL
      FOR UPDATE OF pv
    `, [input.variantId]);
    const variant = variantResult.rows[0];
    if (!variant) throw notFound("This product option is not available.");

    const existing = await client.query<{ quantity: number } & QueryResultRow>(
      "SELECT quantity FROM cart_items WHERE cart_id = $1 AND product_variant_id = $2 FOR UPDATE",
      [id, input.variantId],
    );
    const quantity = (existing.rows[0]?.quantity ?? 0) + input.quantity;
    if (quantity > MAX_QUANTITY) throw badRequest("A cart item cannot exceed 99 units.");
    if (quantity > variant.stock_available) {
      throw new ApiError(409, "INSUFFICIENT_STOCK", "The requested quantity is not currently available.", {
        availableQuantity: variant.stock_available,
      });
    }

    await client.query(`
      INSERT INTO cart_items (cart_id, product_variant_id, quantity)
      VALUES ($1, $2, $3)
      ON CONFLICT (cart_id, product_variant_id)
      DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()
    `, [id, input.variantId, quantity]);
    return id;
  });

  return { cartId, currency: "BDT" as const, ...(await readCart(database, cartId)) };
}

export async function updateGuestCartItem(
  database: Database,
  token: string | undefined,
  itemId: string,
  quantity: number,
) {
  const tokenHash = validToken(token);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw badRequest("Quantity must be between 1 and 99.");
  }

  const cartId = await transaction(database, async (client) => {
    const id = await lockCart(client, tokenHash);
    const result = await client.query<{ stock_available: number } & QueryResultRow>(`
      SELECT (pv.stock_on_hand - pv.stock_reserved)::INT AS stock_available
      FROM cart_items ci
      JOIN product_variants pv ON pv.id = ci.product_variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE ci.id = $1 AND ci.cart_id = $2 AND pv.is_active = TRUE
        AND p.status = 'published' AND p.deleted_at IS NULL
      FOR UPDATE OF ci, pv
    `, [itemId, id]);
    const item = result.rows[0];
    if (!item) throw notFound("This cart item no longer exists.");
    if (quantity > item.stock_available) {
      throw new ApiError(409, "INSUFFICIENT_STOCK", "The requested quantity is not currently available.", {
        availableQuantity: item.stock_available,
      });
    }
    await client.query(
      "UPDATE cart_items SET quantity = $1, updated_at = NOW() WHERE id = $2 AND cart_id = $3",
      [quantity, itemId, id],
    );
    return id;
  });

  return { cartId, currency: "BDT" as const, ...(await readCart(database, cartId)) };
}

export async function removeGuestCartItem(database: Database, token: string | undefined, itemId: string) {
  const tokenHash = validToken(token);
  const cartId = await transaction(database, async (client) => {
    const id = await lockCart(client, tokenHash);
    const result = await client.query("DELETE FROM cart_items WHERE id = $1 AND cart_id = $2", [itemId, id]);
    if (result.rowCount !== 1) throw notFound("This cart item no longer exists.");
    return id;
  });
  return { cartId, currency: "BDT" as const, ...(await readCart(database, cartId)) };
}

export async function clearGuestCart(database: Database, token: string | undefined) {
  const tokenHash = validToken(token);
  const cartId = await transaction(database, async (client) => {
    const id = await lockCart(client, tokenHash);
    await client.query("DELETE FROM cart_items WHERE cart_id = $1", [id]);
    return id;
  });
  return { cartId, currency: "BDT" as const, items: [], subtotalPaisa: 0 };
}

export function isValidCartTokenShape(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}
