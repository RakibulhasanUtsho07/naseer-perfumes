import type { Pool, PoolClient, QueryResultRow } from "pg";
import { ApiError } from "../../http/errors.js";

type Database = Pick<Pool, "query" | "connect">;
type Transaction = Pick<PoolClient, "query" | "release">;

export type AddressInput = {
  label?: string | null | undefined;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null | undefined;
  area?: string | null | undefined;
  city: string;
  district: string;
  postalCode?: string | null | undefined;
  isDefault?: boolean | undefined;
};
export type AddressPatch = {
  label?: string | null | undefined;
  recipientName?: string | undefined;
  phone?: string | undefined;
  addressLine1?: string | undefined;
  addressLine2?: string | null | undefined;
  area?: string | null | undefined;
  city?: string | undefined;
  district?: string | undefined;
  postalCode?: string | null | undefined;
  isDefault?: boolean | undefined;
};

type AddressRow = QueryResultRow & {
  id: string;
  label: string | null;
  recipient_name: string;
  phone_e164: string;
  address_line_1: string;
  address_line_2: string | null;
  area: string | null;
  city: string;
  district: string;
  postal_code: string | null;
  country_code: string;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
};

const COLUMNS =
  "id, label, recipient_name, phone_e164, address_line_1, address_line_2, " +
  "area, city, district, postal_code, country_code, is_default, created_at, updated_at";

const PATCH_COLUMNS: Record<string, string> = {
  label: "label",
  recipientName: "recipient_name",
  phone: "phone_e164",
  addressLine1: "address_line_1",
  addressLine2: "address_line_2",
  area: "area",
  city: "city",
  district: "district",
  postalCode: "postal_code",
  isDefault: "is_default",
};

function toAddress(row: AddressRow) {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone_e164,
    addressLine1: row.address_line_1,
    addressLine2: row.address_line_2,
    area: row.area,
    city: row.city,
    district: row.district,
    postalCode: row.postal_code,
    countryCode: row.country_code,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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

// A parent-row lock serializes every address mutation for the same customer.
async function lockCustomer(client: Transaction, customerId: string): Promise<void> {
  const result = await client.query(
    "SELECT id FROM customers WHERE id = $1 AND status = 'active' AND deleted_at IS NULL FOR UPDATE",
    [customerId],
  );
  if (result.rows.length === 0) {
    throw new ApiError(401, "CUSTOMER_ACCOUNT_UNAVAILABLE", "Please sign in again.");
  }
}

export async function listCustomerAddresses(
  database: Pick<Pool, "query">,
  customerId: string,
) {
  const result = await database.query<AddressRow>(
    "SELECT " + COLUMNS + " FROM customer_addresses WHERE customer_id = $1 " +
    "ORDER BY is_default DESC, created_at ASC, id ASC",
    [customerId],
  );
  return result.rows.map(toAddress);
}

export async function createCustomerAddress(
  database: Database,
  customerId: string,
  input: AddressInput,
) {
  return inTransaction(database, async (client) => {
    await lockCustomer(client, customerId);
    const current = await client.query<{ has_default: boolean } & QueryResultRow>(
      "SELECT EXISTS (SELECT 1 FROM customer_addresses WHERE customer_id = $1 AND is_default = TRUE) AS has_default",
      [customerId],
    );
    const makeDefault = input.isDefault === true || current.rows[0]?.has_default !== true;

    if (makeDefault) {
      await client.query(
        "UPDATE customer_addresses SET is_default = FALSE, updated_at = NOW() " +
        "WHERE customer_id = $1 AND is_default = TRUE",
        [customerId],
      );
    }

    const inserted = await client.query<AddressRow>(
      "INSERT INTO customer_addresses (" +
      "customer_id, label, recipient_name, phone_e164, address_line_1, address_line_2, " +
      "area, city, district, postal_code, country_code, is_default" +
      ") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'BD', $11) " +
      "RETURNING " + COLUMNS,
      [
        customerId, input.label ?? null, input.recipientName, input.phone,
        input.addressLine1, input.addressLine2 ?? null, input.area ?? null,
        input.city, input.district, input.postalCode ?? null, makeDefault,
      ],
    );
    const row = inserted.rows[0];
    if (!row) throw new Error("Database did not return the created address.");
    return toAddress(row);
  });
}

export async function updateCustomerAddress(
  database: Database,
  customerId: string,
  addressId: string,
  input: AddressPatch,
) {
  return inTransaction(database, async (client) => {
    await lockCustomer(client, customerId);
    const current = await client.query<AddressRow>(
      "SELECT " + COLUMNS + " FROM customer_addresses " +
      "WHERE customer_id = $1 AND id = $2 FOR UPDATE",
      [customerId, addressId],
    );
    const existing = current.rows[0];
    if (!existing) throw new ApiError(404, "ADDRESS_NOT_FOUND", "The saved address was not found.");

    if (input.isDefault === true) {
      await client.query(
        "UPDATE customer_addresses SET is_default = FALSE, updated_at = NOW() " +
        "WHERE customer_id = $1 AND is_default = TRUE",
        [customerId],
      );
    }

    const assignments = ["updated_at = NOW()"];
    const values: unknown[] = [customerId, addressId];
    for (const [key, value] of Object.entries(input)) {
      const column = PATCH_COLUMNS[key];
      if (!column) continue;
      values.push(value);
      assignments.push(column + " = $" + values.length);
    }

    const updated = await client.query<AddressRow>(
      "UPDATE customer_addresses SET " + assignments.join(", ") +
      " WHERE customer_id = $1 AND id = $2 RETURNING " + COLUMNS,
      values,
    );
    const row = updated.rows[0];
    if (!row) throw new ApiError(404, "ADDRESS_NOT_FOUND", "The saved address was not found.");

    if (input.isDefault === false && existing.is_default) {
      const next = await client.query<{ id: string } & QueryResultRow>(
        "SELECT id FROM customer_addresses WHERE customer_id = $1 AND id <> $2 " +
        "ORDER BY created_at ASC, id ASC LIMIT 1 FOR UPDATE",
        [customerId, addressId],
      );
      const nextId = next.rows[0]?.id;
      if (nextId) {
        await client.query(
          "UPDATE customer_addresses SET is_default = TRUE, updated_at = NOW() " +
          "WHERE customer_id = $1 AND id = $2",
          [customerId, nextId],
        );
      }
    }
    return toAddress(row);
  });
}

export async function deleteCustomerAddress(
  database: Database,
  customerId: string,
  addressId: string,
): Promise<void> {
  await inTransaction(database, async (client) => {
    await lockCustomer(client, customerId);
    const deleted = await client.query<{ is_default: boolean } & QueryResultRow>(
      "DELETE FROM customer_addresses WHERE customer_id = $1 AND id = $2 RETURNING is_default",
      [customerId, addressId],
    );
    const wasDefault = deleted.rows[0]?.is_default;
    if (wasDefault === undefined) {
      throw new ApiError(404, "ADDRESS_NOT_FOUND", "The saved address was not found.");
    }

    if (wasDefault) {
      const next = await client.query<{ id: string } & QueryResultRow>(
        "SELECT id FROM customer_addresses WHERE customer_id = $1 " +
        "ORDER BY created_at ASC, id ASC LIMIT 1 FOR UPDATE",
        [customerId],
      );
      const nextId = next.rows[0]?.id;
      if (nextId) {
        await client.query(
          "UPDATE customer_addresses SET is_default = TRUE, updated_at = NOW() " +
          "WHERE customer_id = $1 AND id = $2",
          [customerId, nextId],
        );
      }
    }
  });
}
