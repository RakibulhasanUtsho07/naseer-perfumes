import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const outputDir = path.resolve("artifacts/visual-qa");
const viewports = [
  { name: "desktop-1440x900", width: 1440, height: 900 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "mobile-390x844", width: 390, height: 844 },
];
const routes = [
  { name: "home", path: "/" },
  { name: "concept-01", path: "/products/fragrance-concept-01" },
  { name: "concept-02", path: "/products/fragrance-concept-02" },
  { name: "concept-03", path: "/products/fragrance-concept-03" },
  { name: "cart", path: "/cart" },
  { name: "checkout", path: "/checkout" },
  { name: "admin", path: "/admin" },
];
const productFolders = ["amber", "aquatic", "floral-woody"];
const imageViews = ["front", "side", "angle-45", "back"];
const failures = [];
const results = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function fileSafe(value) {
  return value.replaceAll("/", "_").replace(/^_+|_+$/g, "") || "root";
}

async function waitForServer(child) {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Next.js server exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
      lastError = new Error(`Server returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Next.js server did not become ready: ${String(lastError)}`);
}

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1"],
  {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let serverOutput = "";
server.stdout.on("data", (chunk) => { serverOutput += chunk.toString(); });
server.stderr.on("data", (chunk) => { serverOutput += chunk.toString(); });

let browser;

try {
  await mkdir(outputDir, { recursive: true });
  await waitForServer(server);
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader"],
  });

  // Inspect the real source bytes of all twelve product images.
  const assetIssues = [];
  const assetWarnings = [];
  const assetResults = [];

  function identifyImage(bytes) {
    if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
    if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return "png";
    if (bytes.length >= 6 && ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "gif";
    return "unknown";
  }

  for (const folder of productFolders) {
    for (const view of imageViews) {
      const imagePath = `/images/products/${folder}/${view}.webp`;
      const response = await fetch(new URL(imagePath, baseUrl));
      assert(response.ok, `${imagePath}: HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") ?? "";
      const bytes = Buffer.from(await response.arrayBuffer());
      const format = identifyImage(bytes);
      const signatureHex = bytes.subarray(0, 16).toString("hex");
      const asset = {
        type: "asset",
        path: imagePath,
        contentType,
        bytes: bytes.length,
        actualFormat: format,
        extension: "webp",
        signatureHex,
      };
      assetResults.push(asset);
      results.push(asset);
      if (format !== "webp") assetIssues.push(`${imagePath}: actual ${format.toUpperCase()} data has a .webp extension`);
      if (!contentType.toLowerCase().includes("image/webp")) assetIssues.push(`${imagePath}: server Content-Type is ${contentType}`);
      if (folder === "floral-woody" && view === "back") {
        assetWarnings.push(
          `${imagePath}: source is a low-resolution 363×321 screenshot with a visible share overlay; retain only as a documented temporary asset until a clean rear-view photo is supplied.`,
        );
      }
    }
  }

  await writeFile(
    path.join(outputDir, "asset-report.json"),
    JSON.stringify({ checked: assetResults.length, issues: assetIssues, warnings: assetWarnings, assets: assetResults }, null, 2),
  );

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    // All admin routes start unauthenticated in the generic viewport pass.
    // Return a quick 401 from the test-only refresh endpoint so /admin
    // deterministically redirects to the secure login screen.
    await page.route("**/api/v1/admin/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/admin/auth/refresh")) {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "INVALID_ADMIN_REFRESH_TOKEN", message: "No QA session." } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: {} }),
      });
    });

    // Seed the localStorage cart using the existing product detail interaction.
    await page.goto(new URL("/products/fragrance-concept-01", baseUrl).toString(), { waitUntil: "networkidle" });
    const addButton = page.locator(".product-cart-action button");
    await addButton.click();
    await page.getByRole("button", { name: /Added to Bag/i }).waitFor();
    assert(
      await page.evaluate(() => JSON.parse(localStorage.getItem("naseer-perfumes-cart") ?? "[]").length === 1),
      "Add-to-bag did not persist the product to localStorage",
    );

    for (const route of routes) {
      await page.goto(new URL(route.path, baseUrl).toString(), { waitUntil: "networkidle" });
      await page.locator("main").waitFor();
      await page.waitForTimeout(120);
      const metrics = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        mainVisible: Boolean(document.querySelector("main")),
      }));
      assert(
        metrics.documentWidth <= metrics.viewportWidth + 1 &&
          metrics.bodyWidth <= metrics.viewportWidth + 1,
        `${route.path} overflows horizontally at ${viewport.name}: ${JSON.stringify(metrics)}`,
      );
      assert(metrics.mainVisible, `${route.path} has no main content at ${viewport.name}`);

      const screenshotPath = path.join(outputDir, `${route.name}--${viewport.name}.png`);
      await page.screenshot({ path: screenshotPath, animations: "disabled" });
      results.push({
        type: "viewport",
        route: route.path,
        viewport: viewport.name,
        screenshot: path.basename(screenshotPath),
        documentWidth: metrics.documentWidth,
      });
    }

    // The collection filter must reduce the three cards to the chosen category.
    await page.goto(new URL("/", baseUrl).toString(), { waitUntil: "networkidle" });
    await page.locator("#collection").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Warm & Amber", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".luxury-product-card").length === 1,
      undefined,
      { timeout: 5000 },
    );
    const filteredCount = await page.locator(".luxury-product-card").count();
    assert(filteredCount === 1, `Warm & Amber filter returned ${filteredCount} cards instead of 1`);

    // Verify every gallery view selects the expected product image.
    await page.goto(new URL("/products/fragrance-concept-01", baseUrl).toString(), { waitUntil: "networkidle" });
    for (const label of ["Side", "45° View", "Back", "Front"]) {
      const viewButton = page.getByRole("button", { name: label, exact: true });
      await viewButton.click();
      assert(await viewButton.getAttribute("aria-pressed") === "true", `${label} thumbnail did not become selected`);
    }
    const threeDButton = page.getByRole("button", { name: "3D View", exact: true });
    await threeDButton.click();
    assert(await page.locator(".product-gallery-3d").isVisible(), "3D View did not open its viewer stage");

    // Verify a mobile navigation menu opens and closes after route selection.
    if (viewport.width <= 760) {
      await page.goto(new URL("/", baseUrl).toString(), { waitUntil: "networkidle" });
      const menuButton = page.locator('button[aria-controls="mobile-navigation"]');
      await menuButton.click();
      assert(await menuButton.getAttribute("aria-expanded") === "true", "Mobile menu did not open");
      await page.locator("#mobile-navigation").getByRole("link", { name: "Our Story" }).click();
      await page.waitForFunction(
        () => document.querySelector('button[aria-controls="mobile-navigation"]')?.getAttribute("aria-expanded") === "false",
        undefined,
        { timeout: 5000 },
      );
      assert(await menuButton.getAttribute("aria-expanded") === "false", "Mobile menu did not close after navigation");

      await menuButton.click();
      assert(await menuButton.getAttribute("aria-expanded") === "true", "Mobile menu did not reopen for Escape test");
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        () => document.querySelector('button[aria-controls="mobile-navigation"]')?.getAttribute("aria-expanded") === "false",
        undefined,
        { timeout: 5000 },
      );
    }

    // Verify the secure admin login and mobile navigation without requiring
    // live credentials or a deployed PostgreSQL API in storefront visual QA.
    if (viewport.width <= 760) {
      await page.route("**/api/v1/admin/**", async (route) => {
        const url = new URL(route.request().url());
        const path = url.pathname;
        if (path.endsWith("/admin/auth/refresh")) {
          await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "INVALID_ADMIN_REFRESH_TOKEN", message: "No QA session." } }) });
          return;
        }
        if (path.endsWith("/admin/auth/login")) {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ data: { accessToken: "qa-only-access-token", admin: { id: "qa-admin", username: "qa-owner", email: "qa-owner@example.test", role: "owner" } } }),
          });
          return;
        }
        if (path.endsWith("/admin/analytics/overview")) {
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: {
            range: { from: "2026-12-01", to: "2026-12-30", days: 30 },
            summary: { orderCount: 0, deliveredOrders: 0, cancelledOrders: 0, openOrders: 0, newCustomers: 0, orderValuePaisa: 0, collectedRevenuePaisa: 0, paidPaymentCount: 0, averageOrderValuePaisa: 0 },
            ordersByDay: [], topProducts: [],
          } }) });
          return;
        }
        if (path.endsWith("/admin/orders")) {
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { orders: [], pagination: { page: 1, limit: 5, total: 0, pages: 0, hasMore: false } } }) });
          return;
        }
        if (path.endsWith("/admin/catalog/products")) {
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { products: [], pagination: { page: 1, limit: 1, total: 0, pages: 0 } } }) });
          return;
        }
        if (path.endsWith("/admin/customers")) {
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { customers: [], pagination: { page: 1, limit: 20, total: 0, hasMore: false } } }) });
          return;
        }
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: {} }) });
      });

      await page.goto(new URL("/admin", baseUrl).toString(), { waitUntil: "networkidle" });
      await page.waitForURL((url) => url.pathname === "/admin/login", { timeout: 6000 });
      await page.getByLabel("Username or email").fill("qa-owner");
      await page.getByLabel("Password").fill("qa-only-password");
      await page.getByRole("button", { name: "Sign in securely" }).click();
      await page.waitForURL((url) => url.pathname === "/admin", { timeout: 6000 });
      const menuButton = page.getByRole("button", { name: "Open admin navigation" });
      await menuButton.click();
      assert(await page.locator(".admin-sidebar").evaluate((el) => el.classList.contains("admin-sidebar--open")), "Admin menu did not open");
      await page.locator(".admin-sidebar").getByRole("link", { name: "Customers" }).click();
      await page.waitForURL(
        (url) => url.pathname === "/admin/customers",
        { timeout: 6000 },
      );
      assert(new URL(page.url()).pathname === "/admin/customers", "Admin navigation did not reach Customers");
      await page.waitForFunction(
        () => !document.querySelector(".admin-sidebar")?.classList.contains("admin-sidebar--open"),
        undefined,
        { timeout: 5000 },
      );
      await page.unroute("**/api/v1/admin/**");
    }

    // Confirm the real cart and checkout preview remain usable.
    await page.goto(new URL("/cart", baseUrl).toString(), { waitUntil: "networkidle" });
    assert(await page.locator(".cart-product-row").count() === 1, "Cart did not display the added product");
    await page.getByRole("button", { name: "Increase Fragrance Concept 01 quantity" }).click();
    assert((await page.locator(".cart-quantity span").innerText()).trim() === "2", "Cart quantity did not increment");
    await page.goto(new URL("/checkout", baseUrl).toString(), { waitUntil: "networkidle" });
    assert(await page.getByLabel("Full Name").isVisible(), "Checkout form is not visible with a populated cart");
    assert(await page.getByText(/Payment processing is not active in this preview/i).isVisible(), "Checkout does not clearly state preview-only payment processing");

    assert(pageErrors.length === 0, `Browser runtime errors at ${viewport.name}: ${pageErrors.join(" | ")}`);
    results.push({ type: "interactions", viewport: viewport.name, filter: "passed", gallery: "passed", cart: "passed", checkout: "passed", pageErrors });
    await context.close();
  }

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl,
    result: "passed",
    imageAssetsChecked: 12,
    routesChecked: routes.map((route) => route.path),
    viewportsChecked: viewports,
    screenshots: results.filter((result) => result.type === "viewport").length,
    results,
  };
  report.assetIssues = assetIssues;
  report.assetWarnings = assetWarnings;
  report.result = assetIssues.length === 0 ? "passed" : "failed";
  await writeFile(path.join(outputDir, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ result: report.result, imageAssetsChecked: report.imageAssetsChecked, screenshots: report.screenshots, assetIssues, assetWarnings, results: report.results }, null, 2));
  if (assetIssues.length > 0) throw new Error(`Product image format validation failed: ${assetIssues.join("; ")}`);
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error));
  await writeFile(
    path.join(outputDir, "failure-report.txt"),
    [failures.join("\n\n"), "\n--- Next.js server output ---\n", serverOutput].join("\n"),
  ).catch(() => {});
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
}
