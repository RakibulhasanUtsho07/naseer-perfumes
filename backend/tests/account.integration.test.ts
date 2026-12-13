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
import {
  createAccessToken,
  generateRefreshToken,
  hashOpaqueToken,
  hashPassword,
} from "../src/modules/auth/auth.security.js";

test("customer address book enforces ownership, validation, one default and transactional promotion", async (context) => {
  const config = loadConfig();
  const logger = createLogger("silent");
  const database = createDatabasePool(config, logger);
  const suffix = randomUUID().slice(0, 8);
  const customerIds: string[] = [];
  let serverStarted = false;
  const server = createServer(createApp({ config, database, logger }));

  const createIdentity = async (email: string) => {
    const passwordHash = await hashPassword("QA-Address-Book-" + suffix + "-Secure-Password");
    const customerResult = await database.query<{ id: string } & import("pg").QueryResultRow>(
      "INSERT INTO customers (full_name, email, password_hash, status, email_verified_at) " +
      "VALUES ($1, $2, $3, 'active', NOW()) RETURNING id",
      ["QA Address Customer", email, passwordHash],
    );
    const customerId = customerResult.rows[0]?.id;
    assert.ok(customerId);
    customerIds.push(customerId);

    const refreshToken = generateRefreshToken();
    const sessionResult = await database.query<{ id: string } & import("pg").QueryResultRow>(
      "INSERT INTO customer_sessions (customer_id, refresh_token_hash, expires_at) " +
      "VALUES ($1, $2, NOW() + INTERVAL '1 day') RETURNING id",
      [customerId, hashOpaqueToken(refreshToken)],
    );
    const sessionId = sessionResult.rows[0]?.id;
    assert.ok(sessionId);
    return {
      customerId,
      accessToken: createAccessToken({ customerId, sessionId }, config.AUTH_ACCESS_TOKEN_SECRET),
    };
  };

  context.after(async () => {
    if (serverStarted) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
    for (const customerId of customerIds) {
      await database.query("DELETE FROM customers WHERE id = $1", [customerId]);
    }
    await database.end();
  });

  await runMigrations(database);
  const first = await createIdentity("address-owner-" + suffix + "@example.test");
  const second = await createIdentity("address-other-" + suffix + "@example.test");

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  serverStarted = true;
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Address API test server did not bind.");
  const base = "http://127.0.0.1:" + address.port;
  const headers = (token: string) => ({
    "Content-Type": "application/json",
    Authorization: "Bearer " + token,
  });

  const anonymous = await fetch(base + "/api/v1/account/addresses");
  assert.equal(anonymous.status, 401);

  const initialList = await fetch(base + "/api/v1/account/addresses", {
    headers: headers(first.accessToken),
  });
  assert.equal(initialList.status, 200);
  assert.deepEqual((await initialList.json() as { data: { addresses: unknown[] } }).data.addresses, []);

  const addressBody = {
    label: "Home",
    recipientName: "QA Address Customer",
    phone: "01712345678",
    addressLine1: "House 12, Road 4",
    addressLine2: "Floor 3",
    area: "Dhanmondi",
    city: "Dhaka",
    district: "Dhaka",
    postalCode: "1209",
  };

  const createdFirst = await fetch(base + "/api/v1/account/addresses", {
    method: "POST",
    headers: headers(first.accessToken),
    body: JSON.stringify(addressBody),
  });
  assert.equal(createdFirst.status, 201);
  const firstPayload = await createdFirst.json() as { data: { address: { id: string; isDefault: boolean; phone: string } } };
  const firstAddressId = firstPayload.data.address.id;
  assert.equal(firstPayload.data.address.isDefault, true);
  assert.equal(firstPayload.data.address.phone, "+8801712345678");

  const createdSecond = await fetch(base + "/api/v1/account/addresses", {
    method: "POST",
    headers: headers(first.accessToken),
    body: JSON.stringify({ ...addressBody, label: "Work", isDefault: false }),
  });
  assert.equal(createdSecond.status, 201);
  const secondPayload = await createdSecond.json() as { data: { address: { id: string; isDefault: boolean } } };
  const secondAddressId = secondPayload.data.address.id;
  assert.equal(secondPayload.data.address.isDefault, false);

  const invalidPhone = await fetch(base + "/api/v1/account/addresses", {
    method: "POST",
    headers: headers(first.accessToken),
    body: JSON.stringify({ ...addressBody, phone: "123456" }),
  });
  assert.equal(invalidPhone.status, 400);

  const unknownField = await fetch(base + "/api/v1/account/addresses", {
    method: "POST",
    headers: headers(first.accessToken),
    body: JSON.stringify({ ...addressBody, customerId: second.customerId }),
  });
  assert.equal(unknownField.status, 400);

  const wrongOwnerPatch = await fetch(base + "/api/v1/account/addresses/" + firstAddressId, {
    method: "PATCH",
    headers: headers(second.accessToken),
    body: JSON.stringify({ label: "Stolen" }),
  });
  assert.equal(wrongOwnerPatch.status, 404);

  const wrongOwnerDelete = await fetch(base + "/api/v1/account/addresses/" + firstAddressId, {
    method: "DELETE",
    headers: headers(second.accessToken),
  });
  assert.equal(wrongOwnerDelete.status, 404);

  const invalidAddressId = await fetch(base + "/api/v1/account/addresses/not-a-uuid", {
    method: "DELETE",
    headers: headers(first.accessToken),
  });
  assert.equal(invalidAddressId.status, 400);

  const concurrentDefaults = await Promise.all([
    fetch(base + "/api/v1/account/addresses/" + firstAddressId, {
      method: "PATCH",
      headers: headers(first.accessToken),
      body: JSON.stringify({ isDefault: true }),
    }),
    fetch(base + "/api/v1/account/addresses/" + secondAddressId, {
      method: "PATCH",
      headers: headers(first.accessToken),
      body: JSON.stringify({ isDefault: true }),
    }),
  ]);
  assert.deepEqual(concurrentDefaults.map((response) => response.status), [200, 200]);

  const defaultCount = await database.query<{ count: number } & import("pg").QueryResultRow>(
    "SELECT COUNT(*)::INT AS count FROM customer_addresses WHERE customer_id = $1 AND is_default = TRUE",
    [first.customerId],
  );
  assert.equal(defaultCount.rows[0]?.count, 1);

  const listed = await fetch(base + "/api/v1/account/addresses", {
    headers: headers(first.accessToken),
  });
  const listedPayload = await listed.json() as {
    data: { addresses: Array<{ id: string; isDefault: boolean }> };
  };
  assert.equal(listedPayload.data.addresses.length, 2);
  const defaultAddress = listedPayload.data.addresses.find((item) => item.isDefault);
  assert.ok(defaultAddress);

  const clearDefault = await fetch(base + "/api/v1/account/addresses/" + defaultAddress.id, {
    method: "PATCH",
    headers: headers(first.accessToken),
    body: JSON.stringify({ isDefault: false }),
  });
  assert.equal(clearDefault.status, 200);

  const promoted = await fetch(base + "/api/v1/account/addresses", {
    headers: headers(first.accessToken),
  });
  const promotedPayload = await promoted.json() as {
    data: { addresses: Array<{ id: string; isDefault: boolean }> };
  };
  assert.equal(promotedPayload.data.addresses.filter((item) => item.isDefault).length, 1);
  assert.notEqual(promotedPayload.data.addresses.find((item) => item.isDefault)?.id, defaultAddress.id);

  const currentDefault = promotedPayload.data.addresses.find((item) => item.isDefault);
  assert.ok(currentDefault);
  const deleteDefault = await fetch(base + "/api/v1/account/addresses/" + currentDefault.id, {
    method: "DELETE",
    headers: headers(first.accessToken),
  });
  assert.equal(deleteDefault.status, 204);

  const afterDelete = await fetch(base + "/api/v1/account/addresses", {
    headers: headers(first.accessToken),
  });
  const afterDeletePayload = await afterDelete.json() as {
    data: { addresses: Array<{ id: string; isDefault: boolean }> };
  };
  assert.equal(afterDeletePayload.data.addresses.length, 1);
  assert.equal(afterDeletePayload.data.addresses[0]?.isDefault, true);

  const logout = await fetch(base + "/api/v1/auth/logout", {
    method: "POST",
    headers: { Authorization: "Bearer " + first.accessToken },
  });
  assert.equal(logout.status, 204);
  const revoked = await fetch(base + "/api/v1/account/addresses", {
    headers: headers(first.accessToken),
  });
  assert.equal(revoked.status, 401);
});
