import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const baseUrl = "http://127.0.0.1:3000";
const outputDir = path.resolve("artifacts/visual-qa");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3000"],
  { env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"] },
);
let serverOutput = "";
server.stdout.on("data", (chunk) => { serverOutput += chunk.toString(); });
server.stderr.on("data", (chunk) => { serverOutput += chunk.toString(); });

async function waitForServer() {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error("Next.js exited early: " + server.exitCode);
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
      lastError = new Error("HTTP " + response.status);
    } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Next.js did not become ready: " + String(lastError));
}

function mockApi(role) {
  const state = {
    validSession: false,
    refreshCount: 0,
    loginCount: 0,
    team: [
      { id: "owner-id", username: "e2e-owner", email: "owner@example.test", role: "owner", isActive: true, lastLoginAt: null, createdAt: "2026-12-01T00:00:00.000Z" },
      { id: "manager-id", username: "e2e-manager", email: "manager@example.test", role: "manager", isActive: true, lastLoginAt: null, createdAt: "2026-12-02T00:00:00.000Z" },
    ],
    store: {
      storeNameEn: "Naseer Perfumes", storeNameBn: "নাসির পারফিউমস",
      supportEmail: "support@example.test", supportPhone: null, whatsappNumber: null,
      logoUrl: null, faviconUrl: null, facebookUrl: null, instagramUrl: null, tiktokUrl: null,
      addressEn: null, addressBn: null,
    },
    checkout: { shippingFeePaisa: 8000, taxRateBps: 0, codEnabled: false },
    uploaded: [],
    invitationAccepted: false,
    inviteCreated: false,
    settingsSaved: false,
  };
  const identity = role === "owner"
    ? { id: "owner-id", username: "e2e-owner", email: "owner@example.test", role: "owner" }
    : { id: "manager-id", username: "e2e-manager", email: "manager@example.test", role: "manager" };
  const productId = "e2e-product-id";
  const product = {
    id: productId, category_id: "e2e-category", slug: "qa-e2e-perfume", name_en: "QA E2E Perfume",
    name_bn: "কিউএ ই২ই পারফিউম", short_description_en: "A browser QA product",
    short_description_bn: null, description_en: "A product fixture for browser QA.",
    description_bn: null, fragrance_family: "Woody", concentration: "EDP", gender: null,
    manufacturer: "Naseer", model_3d_url: null, tags: ["qa", "e2e"], status: "draft",
  };
  const variant = {
    id: "e2e-variant-id", sku: "E2E-SKU", size_ml: "50", price_paisa: "150000",
    compare_at_price_paisa: null, stock_on_hand: 5, stock_reserved: 0,
    is_default: true, is_active: true, position: 0,
  };
  return {
    state,
    async handler(route) {
      const request = route.request();
      const url = new URL(request.url());
      const pathName = url.pathname.replace(/^\/api\/v1/, "");
      const method = request.method();
      const headers = request.headers();
      const json = (status, data, extraHeaders = {}) => route.fulfill({
        status,
        contentType: "application/json",
        headers: extraHeaders,
        body: JSON.stringify(status >= 400 ? { error: { code: "E2E_MOCK_ERROR", message: data } } : { data }),
      });
      const cookie = (value) => "naseer_admin_refresh=" + value + "; Path=/api/v1/admin/auth/refresh; HttpOnly; SameSite=Lax; Max-Age=43200";

      if (pathName === "/admin/auth/refresh" && method === "POST") {
        state.refreshCount += 1;
        if (headers["x-admin-refresh-request"] !== "1" || !state.validSession || !(headers.cookie || "").includes("naseer_admin_refresh=")) {
          return json(401, "No valid test refresh session.");
        }
        return json(200, { accessToken: "e2e-" + role + "-rotated-access", admin: identity }, { "Set-Cookie": cookie("rotated-" + role + "-" + state.refreshCount) });
      }
      if (pathName === "/admin/auth/login" && method === "POST") {
        state.loginCount += 1;
        const body = request.postDataJSON();
        if (!body || typeof body.identifier !== "string" || body.password !== "qa-e2e-password") return json(401, "Invalid E2E credentials.");
        state.validSession = true;
        return json(200, { accessToken: "e2e-" + role + "-access", admin: identity }, { "Set-Cookie": cookie("session-" + role) });
      }
      if (pathName === "/admin/auth/logout" && method === "POST") {
        state.validSession = false;
        return route.fulfill({ status: 204, headers: { "Set-Cookie": "naseer_admin_refresh=; Path=/api/v1/admin/auth/refresh; HttpOnly; SameSite=Lax; Max-Age=0" } });
      }
      if (pathName === "/admin/analytics/overview") return json(200, {
        range: { from: "2026-12-01", to: "2026-12-13", days: 13 },
        summary: { orderCount: 2, deliveredOrders: 1, cancelledOrders: 0, openOrders: 1, newCustomers: 1, orderValuePaisa: 300000, collectedRevenuePaisa: 150000, paidPaymentCount: 1, averageOrderValuePaisa: 150000 },
        ordersByDay: [], topProducts: [],
      });
      if (pathName === "/admin/orders") return json(200, { orders: [], pagination: { page: 1, limit: 20, total: 0, pages: 0, hasMore: false } });
      if (pathName === "/admin/catalog/products" && method === "GET") return json(200, { products: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } });
      if (pathName === "/admin/catalog/categories") return json(200, { categories: [{ id: "e2e-category", name_en: "Fragrance", is_active: true }] });
      if (pathName === "/admin/catalog/products/" + productId && method === "GET") return json(200, { product, variants: [variant], media: state.uploaded });
      if (pathName === "/admin/catalog/products/" + productId + "/media/upload" && method === "PUT") {
        const bytes = request.postDataBuffer() || Buffer.alloc(0);
        const uploaded = {
          id: "uploaded-e2e-media", asset_kind: "image", url: "https://cdn.example.test/products/" + productId + "/e2e.png",
          alt_text_en: headers["x-image-alt-en"], alt_text_bn: headers["x-image-alt-bn"] ? decodeURIComponent(headers["x-image-alt-bn"]) : null,
          mime_type: headers["content-type"], is_primary: true, is_active: true, position: 0,
        };
        state.uploaded = [uploaded];
        state.uploadByteLength = bytes.length;
        state.uploadAuthorized = (headers.authorization || "").startsWith("Bearer e2e-owner-");
        return json(201, { media: uploaded });
      }
      if (pathName === "/admin/team") {
        if (role !== "owner") return json(403, "Only the Owner role can manage administrators.");
        return json(200, { team: state.team, actor: { id: identity.id, role } });
      }
      if (pathName === "/admin/team/invitations" && method === "POST") {
        if (role !== "owner") return json(403, "Owner role required.");
        state.inviteCreated = true;
        const body = request.postDataJSON();
        return json(201, {
          invitation: { id: "e2e-invitation-id", username: body.username, email: body.email, expiresAt: "2026-12-15T00:00:00.000Z" },
          invitationToken: "A".repeat(64), delivery: "manual", deliveryNote: "Share the token securely.",
        });
      }
      if (pathName === "/admin/settings/store") {
        if (role !== "owner") return json(403, "Only the Owner role can view or change store and checkout settings.");
        if (method === "PUT") {
          state.store = request.postDataJSON();
          state.settingsSaved = true;
        }
        return json(200, { configured: true, settings: state.store });
      }
      if (pathName === "/admin/settings/checkout") {
        if (role !== "owner") return json(403, "Only the Owner role can view or change checkout settings.");
        if (method === "PUT") state.checkout = request.postDataJSON();
        return json(200, { configured: true, settings: state.checkout });
      }
      if (pathName === "/admin/team/invitations/accept" && method === "POST") {
        const body = request.postDataJSON();
        state.invitationAccepted = body.invitationToken === "A".repeat(64) && body.password === "qa-manager-password-2026";
        if (!state.invitationAccepted) return json(400, "Invitation payload was invalid.");
        return json(201, { manager: { username: "e2e-manager", email: "manager@example.test", role: "manager" } });
      }
      if (pathName.startsWith("/admin/settings/") || pathName === "/admin/team") return json(403, "Owner role required.");
      return json(200, {});
    },
  };
}

async function installMocks(page, mock) {
  await page.route("**/api/v1/admin/**", (route) => mock.handler(route));
}

async function signIn(page, identifier) {
  await page.goto(baseUrl + "/admin/login", { waitUntil: "networkidle" });
  await page.getByLabel("Username or email").fill(identifier);
  await page.getByLabel("Password").fill("qa-e2e-password");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await page.waitForURL((url) => url.pathname === "/admin", { timeout: 8000 });
  await page.locator(".admin-profile").waitFor();
}

let browser;
const report = { result: "passed", owner: {}, manager: {}, invitationAcceptance: {}, errors: [] };
try {
  await mkdir(outputDir, { recursive: true });
  await waitForServer();
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

  const ownerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ownerPage = await ownerContext.newPage();
  const ownerErrors = [];
  ownerPage.on("pageerror", (error) => ownerErrors.push(error.message));
  const ownerMock = mockApi("owner");
  await installMocks(ownerPage, ownerMock);
  await signIn(ownerPage, "e2e-owner");

  const ownerCookies = await ownerContext.cookies(baseUrl + "/api/v1/admin/auth/refresh");
  const refreshCookie = ownerCookies.find((item) => item.name === "naseer_admin_refresh");
  assert.ok(refreshCookie, "Owner login did not set the admin refresh cookie.");
  assert.equal(refreshCookie.httpOnly, true, "Admin refresh cookie must be HttpOnly.");
  assert.equal(refreshCookie.path, "/api/v1/admin/auth/refresh");
  assert.equal(await ownerPage.locator('.admin-nav-link[href="/admin/team"]').count(), 1);
  assert.equal(await ownerPage.locator('.admin-nav-link[href="/admin/settings"]').count(), 1);

  await ownerPage.goto(baseUrl + "/admin/team", { waitUntil: "networkidle" });
  await ownerPage.getByText("e2e-manager", { exact: true }).waitFor();
  await ownerPage.getByLabel("Username", { exact: true }).fill("e2e-new-manager");
  await ownerPage.getByLabel("Email address", { exact: true }).fill("new-manager@example.test");
  await ownerPage.getByRole("button", { name: /Create invitation/i }).click();
  await ownerPage.getByLabel("One-time Manager invitation token").waitFor();
  assert.equal(await ownerPage.getByLabel("One-time Manager invitation token").inputValue(), "A".repeat(64));
  assert.equal(ownerMock.state.inviteCreated, true);
  await ownerPage.screenshot({ path: path.join(outputDir, "admin-owner-team-1440x900.png"), animations: "disabled" });

  await ownerPage.goto(baseUrl + "/admin/settings", { waitUntil: "networkidle" });
  await ownerPage.getByLabel("Store name (English)").waitFor();
  await ownerPage.getByLabel("Support email").fill("admin-updated@example.test");
  await ownerPage.getByRole("button", { name: /Save store profile/i }).click();
  await ownerPage.getByText("Public store profile saved.", { exact: true }).waitFor();
  assert.equal(ownerMock.state.settingsSaved, true);
  assert.equal(ownerMock.state.store.supportEmail, "admin-updated@example.test");
  await ownerPage.screenshot({ path: path.join(outputDir, "admin-owner-settings-1440x900.png"), animations: "disabled" });

  const productId = "e2e-product-id";
  await ownerPage.goto(baseUrl + "/admin/products/" + productId, { waitUntil: "networkidle" });
  await ownerPage.getByText("QA E2E Perfume", { exact: true }).waitFor();
  const imageBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qT8AAAAASUVORK5CYII=", "base64");
  await ownerPage.getByLabel("Upload product image").setInputFiles({ name: "qa-product.png", mimeType: "image/png", buffer: imageBytes });
  await ownerPage.getByLabel("Upload alt text (English)").fill("QA perfume bottle image");
  await ownerPage.getByLabel("Upload alt text (Bangla)").fill("কিউএ পারফিউম বোতল");
  await ownerPage.getByRole("button", { name: /Upload and set primary image/i }).click();
  await ownerPage.getByText("Image uploaded and registered as the primary product image.", { exact: true }).waitFor();
  assert.equal(ownerMock.state.uploadByteLength, imageBytes.length);
  assert.equal(ownerMock.state.uploadAuthorized, true);
  assert.equal(ownerMock.state.uploaded[0].mime_type, "image/png");
  assert.equal(ownerMock.state.uploaded[0].alt_text_en, "QA perfume bottle image");
  assert.equal(ownerMock.state.uploaded[0].alt_text_bn, "কিউএ পারফিউম বোতল");

  const restoredPage = await ownerContext.newPage();
  await installMocks(restoredPage, ownerMock);
  await restoredPage.goto(baseUrl + "/admin", { waitUntil: "networkidle" });
  await restoredPage.locator(".admin-profile").waitFor();
  assert.ok(ownerMock.state.refreshCount >= 2, "A new page did not restore the Owner session through the refresh endpoint.");
  const rotatedCookies = await ownerContext.cookies(baseUrl + "/api/v1/admin/auth/refresh");
  assert.ok(rotatedCookies.find((item) => item.name === "naseer_admin_refresh")?.value.startsWith("rotated-owner-"));
  await restoredPage.getByRole("button", { name: /Sign out/i }).click();
  await restoredPage.waitForURL((url) => url.pathname === "/admin/login", { timeout: 8000 });
  assert.equal(ownerMock.state.validSession, false);
  assert.equal(ownerErrors.length, 0, "Owner browser runtime errors: " + ownerErrors.join(" | "));
  report.owner = {
    login: "passed", httpOnlyRefreshCookie: "passed", teamInvitation: "passed",
    storeSettings: "passed", productImageUploadUi: "passed", refreshRotation: "passed", logout: "passed",
  };
  await ownerContext.close();

  const managerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const managerPage = await managerContext.newPage();
  const managerErrors = [];
  managerPage.on("pageerror", (error) => managerErrors.push(error.message));
  const managerMock = mockApi("manager");
  await installMocks(managerPage, managerMock);
  await signIn(managerPage, "e2e-manager");

  assert.equal(await managerPage.locator('.admin-nav-link[href="/admin/team"]').count(), 0, "Manager must not see Team navigation.");
  assert.equal(await managerPage.locator('.admin-nav-link[href="/admin/settings"]').count(), 0, "Manager must not see Settings navigation.");
  await managerPage.goto(baseUrl + "/admin/settings", { waitUntil: "networkidle" });
  await managerPage.getByText("Only the Owner role can view or change store and checkout settings.", { exact: true }).waitFor();
  await managerPage.goto(baseUrl + "/admin/team", { waitUntil: "networkidle" });
  await managerPage.getByText("Only the Owner role can manage administrators.", { exact: true }).waitFor();
  assert.equal(managerErrors.length, 0, "Manager browser runtime errors: " + managerErrors.join(" | "));
  report.manager = { login: "passed", restrictedNavigation: "passed", directSettingsGuard: "passed", directTeamGuard: "passed" };
  await managerContext.close();

  const inviteContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const invitePage = await inviteContext.newPage();
  const inviteMock = mockApi("manager");
  await installMocks(invitePage, inviteMock);
  await invitePage.goto(baseUrl + "/admin/invite", { waitUntil: "networkidle" });
  await invitePage.getByLabel("Invitation token").fill("A".repeat(64));
  await invitePage.getByLabel("Create password").fill("qa-manager-password-2026");
  await invitePage.getByLabel("Confirm password").fill("qa-manager-password-2026");
  await invitePage.getByRole("button", { name: "Accept invitation" }).click();
  await invitePage.getByText("Welcome,", { exact: false }).waitFor();
  assert.equal(inviteMock.state.invitationAccepted, true);
  await invitePage.screenshot({ path: path.join(outputDir, "admin-invitation-accepted-390x844.png"), animations: "disabled" });
  report.invitationAcceptance = { publicTokenAcceptance: "passed", mobileViewport: "passed" };
  await inviteContext.close();

  assert.equal(ownerErrors.length, 0);
  assert.equal(managerErrors.length, 0);
  report.generatedAt = new Date().toISOString();
  report.result = "passed";
  await writeFile(path.join(outputDir, "admin-auth-e2e.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.result = "failed";
  report.errors.push(error instanceof Error ? error.stack ?? error.message : String(error));
  report.serverOutput = serverOutput;
  report.generatedAt = new Date().toISOString();
  await writeFile(path.join(outputDir, "admin-auth-e2e-failure.json"), JSON.stringify(report, null, 2)).catch(() => {});
  console.error(report.errors.join("\n\n"));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
}
