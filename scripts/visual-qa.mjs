import { spawn } from "node:child_process";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const outputDir = path.resolve("artifacts/visual-qa");
const viewports = [
  { name: "mobile-360x800", width: 360, height: 800 },
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "desktop-1024x810", width: 1024, height: 810 },
  { name: "desktop-1280x900", width: 1280, height: 900 },
  { name: "reference-1440x810", width: 1440, height: 810 },
  { name: "wide-1920x1080", width: 1920, height: 1080 },
];
const routes = [
  "/", "/collection", "/our-story", "/journal", "/journal/building-a-signature",
  "/stores", "/contact", "/social", "/find-your-scent",
  "/products/fragrance-concept-01", "/products/fragrance-concept-02",
  "/products/fragrance-concept-03", "/cart", "/checkout",
  "/policies/shipping", "/policies/returns", "/policies/privacy", "/policies/terms",
  "/admin",
];
const productFolders = ["amber", "aquatic", "floral-woody"];
const imageViews = ["front", "side", "angle-45", "back"];
const results = [];
const failures = [];
const warnings = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function identifyImage(bytes) {
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return "png";
  return "unknown";
}

async function waitForServer(child) {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Next.js server exited with code ${child.exitCode}`);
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

async function directoryBytes(directory) {
  let total = 0;
  let files = 0;
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else {
        const info = await stat(full);
        total += info.size;
        files += 1;
      }
    }
  }
  await walk(directory);
  return { bytes: total, files };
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

  const assetResults = [];
  for (const folder of productFolders) {
    for (const view of imageViews) {
      const assetPath = `/images/products/${folder}/${view}.webp`;
      const response = await fetch(new URL(assetPath, baseUrl));
      assert(response.ok, `${assetPath}: HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") ?? "";
      const bytes = Buffer.from(await response.arrayBuffer());
      const format = identifyImage(bytes);
      assert(format === "webp", `${assetPath}: expected WEBP, found ${format}`);
      assert(contentType.toLowerCase().includes("image/webp"), `${assetPath}: unexpected Content-Type ${contentType}`);
      assetResults.push({ path: assetPath, bytes: bytes.length, format, contentType });
      if (folder === "floral-woody" && view === "back") {
        warnings.push(`${assetPath}: temporary 363×321 screenshot with share overlay; replace with an original clean rear-view photo before launch.`);
      }
    }
  }

  const seoChecks = {};
  for (const endpoint of ["/sitemap.xml", "/robots.txt"]) {
    const response = await fetch(new URL(endpoint, baseUrl));
    assert(response.ok, `${endpoint}: HTTP ${response.status}`);
    seoChecks[endpoint] = { status: response.status, contentType: response.headers.get("content-type") };
    if (endpoint === "/sitemap.xml") {
      const xml = await response.text();
      assert(xml.includes("<urlset"), "sitemap.xml did not return a sitemap URL set");
      assert(xml.includes("/collection"), "sitemap.xml is missing /collection");
      assert(!xml.includes("fragrance-concept-01"), "Unpublished concept product must not be in sitemap");
    } else {
      const text = await response.text();
      assert(text.includes("Sitemap:"), "robots.txt is missing the sitemap declaration");
      assert(text.includes("/admin/"), "robots.txt is missing the admin disallow rule");
    }
  }

  const viewportResults = [];
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const pageErrors = [];
    const failedResponses = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 500) failedResponses.push(`${response.status()} ${response.url()}`);
    });

    for (const route of routes) {
      const response = await page.goto(new URL(route, baseUrl).toString(), { waitUntil: "domcontentloaded" });
      assert(response?.ok(), `${route} returned HTTP ${response?.status() ?? "no response"} at ${viewport.name}`);
      await page.locator("main").first().waitFor({ state: "visible" });
      await page.evaluate(() => document.fonts.ready);
      const contrastAudit = await page.evaluate(() => {
        function relativeLuminance(hex) {
          const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
          const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
          return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
        }
        function contrast(foreground, background) {
          const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
          return (values[0] + 0.05) / (values[1] + 0.05);
        }
        const root = getComputedStyle(document.documentElement);
        const token = (name) => root.getPropertyValue(name).trim();
        return {
          inkOnIvory: contrast(token("--ink"), token("--ivory")),
          mutedOnIvory: contrast(token("--muted"), token("--ivory")),
          mutedOnDark: contrast(token("--muted-on-dark"), token("--ink")),
          goldOnDark: contrast(token("--gold"), token("--ink")),
        };
      });
      assert(contrastAudit.inkOnIvory >= 4.5, `Ink/ivory contrast below WCAG AA: ${contrastAudit.inkOnIvory.toFixed(2)}`);
      assert(contrastAudit.mutedOnIvory >= 4.5, `Muted/ivory contrast below WCAG AA: ${contrastAudit.mutedOnIvory.toFixed(2)}`);
      assert(contrastAudit.mutedOnDark >= 4.5, `Muted/dark contrast below WCAG AA: ${contrastAudit.mutedOnDark.toFixed(2)}`);
      assert(contrastAudit.goldOnDark >= 4.5, `Gold/dark contrast below WCAG AA: ${contrastAudit.goldOnDark.toFixed(2)}`);

      if (route === "/") {
        // Let the short editorial entrance complete before capturing the real first viewport.
        await page.waitForTimeout(1100);
      }

      const metrics = await page.evaluate(() => {
        const lcp = performance.getEntriesByType("largest-contentful-paint").at(-1);
        const imageWithoutAlt = [...document.querySelectorAll("img")].filter((image) => !image.hasAttribute("alt"));
        const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null;
        const horizontalOverflow = document.documentElement.scrollWidth > window.innerWidth + 1 ||
          document.body.scrollWidth > window.innerWidth + 1;
        const overflowingElements = [...document.querySelectorAll("body *")]
          .map((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              tag: element.tagName.toLowerCase(),
              id: element.id || "",
              className: typeof element.className === "string" ? element.className : "",
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
              display: style.display,
              position: style.position,
            };
          })
          .filter((element) =>
            element.display !== "none" &&
            element.width > 0 &&
            (element.right > window.innerWidth + 1 || element.left < -1 || element.scrollWidth > element.clientWidth + 2)
          )
          .sort((a, b) => Math.max(b.right - window.innerWidth, b.scrollWidth - b.clientWidth) - Math.max(a.right - window.innerWidth, a.scrollWidth - a.clientWidth))
          .slice(0, 16);
        return {
          width: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          horizontalOverflow,
          overflowingElements,
          mainCount: document.querySelectorAll("main").length,
          imageWithoutAlt: imageWithoutAlt.length,
          canonical,
          lcpMs: lcp ? Math.round(lcp.startTime) : null,
        };
      });
      assert(!metrics.horizontalOverflow, `${route} has horizontal overflow at ${viewport.name}: ${JSON.stringify(metrics)}`);
      assert(metrics.mainCount >= 1, `${route} has no main landmark`);
      if (route === "/") {
        const hero = page.locator(".aura-hero");
        assert(await hero.isVisible(), `Reference hero is missing at ${viewport.name}`);
        assert(await hero.getByRole("heading", { name: "Ethereal Essence" }).isVisible(), `Initial hero headline is not visible at ${viewport.name}`);
        const heroText = await hero.innerText();
        assert(!/\\bTODO\\b|\\[FILL\\]/i.test(heroText), `Hero exposes an unfinished content placeholder at ${viewport.name}`);
        assert(await page.locator(".aura-hero__bottle").isVisible(), `Hero bottle is missing at ${viewport.name}`);
        assert(await page.locator(".aura-hero__orbit--outer").count() === 1, `Hero orbit animation layer is missing at ${viewport.name}`);
        assert(await page.locator(".aura-hero__actions a").count() === 2, `Hero should show collection and scent-finder actions at ${viewport.name}`);
        assert(await page.locator(".naseer-trust-strip").count() === 0, `Removed feature-count strip should not appear at ${viewport.name}`);

        assert(await page.locator(".naseer-fragrance-edit").count() === 0, `Removed Fragrance Edit section reappeared at ${viewport.name}`);
        assert(await page.locator(".naseer-experiences").count() === 0, `Removed experience directory reappeared at ${viewport.name}`);
        assert(await page.locator(".naseer-trust-strip").count() === 0, `Removed numbered trust strip reappeared at ${viewport.name}`);
        assert(await page.locator(".reference-products").count() === 1, `Featured Products section is missing at ${viewport.name}`);

        const headerGeometry = await page.locator(".aura-navbar").evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return { height: Math.round(rect.height), top: Math.round(rect.top), position: style.position };
        });
        assert(headerGeometry.height === 72, `Navbar should be 72px high at ${viewport.name}, found ${headerGeometry.height}px`);
        assert(headerGeometry.top === 0, `Navbar should start at the top of the first viewport at ${viewport.name}, found top=${headerGeometry.top}px`);
        assert(await page.locator(".aura-hero__description").isVisible(), `Hero supporting copy is not visible at ${viewport.name}`);
        const heroAsideMetrics = await page.locator(".aura-hero__right").evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            opacity: Number(style.opacity),
            color: style.color,
            text: element.textContent?.trim() ?? "",
          };
        });
        console.log(`[hero-layout] ${viewport.name}: ${JSON.stringify(heroAsideMetrics)}`);
        assert(heroAsideMetrics.width >= 200 && heroAsideMetrics.height >= 100, `Hero right column has no usable layout at ${viewport.name}: ${JSON.stringify(heroAsideMetrics)}`);
        assert(heroAsideMetrics.opacity > 0.98, `Hero right column entrance has not completed at ${viewport.name}: ${heroAsideMetrics.opacity}`);
        assert(heroAsideMetrics.text.length > 40, `Hero right column copy is missing at ${viewport.name}`);
        if (viewport.width > 1120) {
          const desktopLinks = page.locator(".aura-navbar__links.desktop-nav > a");
          assert(await desktopLinks.count() === 4, `Desktop navigation should have four links at ${viewport.name}`);
          assert(await page.locator('.aura-navbar__links a[aria-current="page"]').count() === 1, `Desktop primary navigation should identify one current page at ${viewport.name}`);
          const previewTitles = [];
          for (let index = 0; index < 4; index += 1) {
            await desktopLinks.nth(index).hover();
            const preview = page.locator(".aura-navbar__preview");
            await preview.waitFor({ state: "visible" });
            assert(await preview.locator("h2").isVisible(), `Hover preview title did not appear for navigation item ${index + 1}`);
            assert(await preview.locator(".aura-navbar__preview-item").count() === 3, `Hover preview should contain three useful destinations for navigation item ${index + 1}`);
            const previewText = await preview.innerText();
            assert(previewText.length > 100, `Hover preview content is too short for navigation item ${index + 1}`);
            previewTitles.push((await preview.locator("h2").innerText()).trim());
            const previewBounds = await preview.boundingBox();
            assert(Boolean(previewBounds && previewBounds.x >= 0 && previewBounds.x + previewBounds.width <= viewport.width + 1), `Hover preview overflows the viewport at ${viewport.name}`);
          }
          assert(new Set(previewTitles).size === 4, `Navigation hover previews should have unique editorial content at ${viewport.name}`);
          await page.mouse.move(8, 8);
          await page.waitForFunction(() => !document.querySelector(".aura-navbar__preview"));
        }
      }
      assert(metrics.imageWithoutAlt === 0, `${route} has ${metrics.imageWithoutAlt} images without alt attributes`);
      if (route !== "/journal" && !route.startsWith("/journal/") && !route.startsWith("/social") && !route.startsWith("/policies") && route !== "/cart" && route !== "/checkout" && route !== "/admin" && route !== "/stores" && route !== "/contact") {
        assert(Boolean(metrics.canonical), `${route} is missing a canonical URL`);
      }
      if (metrics.lcpMs !== null && metrics.lcpMs > 2500) warnings.push(`${route} at ${viewport.name}: observed LCP ${metrics.lcpMs}ms (target < 2500ms)`);

      if (route === "/") {
        // Restore the initial hero state before capture.
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForFunction(() =>
          window.scrollY === 0 &&
          document.querySelector(".aura-navbar")?.classList.contains("site-header--home-top") &&
          !document.querySelector(".aura-navbar")?.classList.contains("site-header--hidden")
        );
        await page.waitForTimeout(1100);
      }
      const screenshotPath = path.join(outputDir, `${route === "/" ? "home" : route.slice(1).replaceAll("/", "--")}--${viewport.name}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: route === "/our-story" });
      viewportResults.push({
        route,
        viewport: viewport.name,
        screenshot: path.basename(screenshotPath),
        documentWidth: metrics.documentWidth,
        imageWithoutAlt: metrics.imageWithoutAlt,
        canonical: metrics.canonical,
        lcpMs: metrics.lcpMs,
      });
    }

    // Product details: typed gallery, zoom, sticky purchase action and structured-data gate.
    await page.goto(new URL("/products/fragrance-concept-01", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    for (const name of ["Show side product image", "Show angle-45 product image", "Show back product image", "Show front product image"]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.click();
      assert(await button.getAttribute("aria-pressed") === "true", `${name} did not select the image view`);
    }
    await page.getByRole("button", { name: "Open larger product image" }).click();
    assert(await page.getByRole("dialog", { name: /Enlarged image/ }).isVisible(), "Gallery zoom lightbox did not open");
    await page.keyboard.press("Escape");
    assert(await page.getByRole("dialog", { name: /Enlarged image/ }).count() === 0, "Escape did not close gallery zoom");
    await page.getByRole("button", { name: "Show interactive 3D product viewer" }).click();
    assert(await page.locator(".product-gallery-3d").isVisible(), "3D viewer stage did not open");
    assert(await page.locator('script[type="application/ld+json"]').count() === 0, "Unconfirmed concept must not emit Product JSON-LD");

    // Add-to-bag, mini-cart and legacy cart route compatibility.
    await page.locator(".product-purchase-panel__add").click();
    await page.getByRole("button", { name: /Added to Bag/i }).waitFor();
    assert(
      await page.evaluate(() => JSON.parse(localStorage.getItem("naseer-perfumes-cart") ?? "[]").length === 1),
      "Add-to-bag did not persist the product",
    );
    // The header intentionally hides while scrolling down; return to the top before opening the bag.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(() =>
      window.scrollY === 0 &&
      !document.querySelector(".site-header")?.classList.contains("site-header--hidden")
    );
    await page.getByRole("button", { name: /Open shopping bag/ }).click();
    const miniCart = page.getByRole("dialog", { name: /Your bag/ });
    assert(await miniCart.isVisible(), "Mini-cart drawer did not open");
    await miniCart.getByRole("button", { name: /Increase Fragrance Concept 01 quantity/ }).click();
    assert((await miniCart.locator(".mini-cart-quantity span").innerText()).trim() === "2", "Mini-cart quantity did not update");
    await miniCart.getByRole("button", { name: "Close bag" }).click();

    await page.goto(new URL("/cart", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    assert(await page.locator(".cart-product-row").count() === 1, "Cart page did not display the added product");
    assert((await page.locator(".cart-quantity span").innerText()).trim() === "2", "Cart page did not retain mini-cart quantity");
    await page.goto(new URL("/checkout", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    assert(await page.getByLabel("Full Name").isVisible(), "Checkout details did not render with an item in the cart");

    // Search by collection/mood and region selector preferences.
    await page.goto(new URL("/", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    if (viewport.width <= 1120) {
      // Confirm client hydration through a real mobile-menu interaction before testing the global shortcut.
      const mobileMenuButton = page.locator('button[aria-controls="mobile-navigation"]');
      await mobileMenuButton.waitFor({ state: "visible" });
      await mobileMenuButton.click();
      await page.waitForFunction(() =>
        document.querySelector('button[aria-controls="mobile-navigation"]')?.getAttribute("aria-expanded") === "true"
      );
      await page.keyboard.press("Escape");
      await page.waitForFunction(() =>
        document.querySelector('button[aria-controls="mobile-navigation"]')?.getAttribute("aria-expanded") === "false"
      );
      await page.keyboard.press("Control+k");
    } else {
      await page.getByRole("button", { name: "Search fragrances", exact: true }).click();
    }
    const searchDialog = page.getByRole("dialog", { name: "FIND YOUR FRAGRANCE" });
    assert(await searchDialog.isVisible(), "Search overlay did not open");
    await searchDialog.getByRole("searchbox").fill("amber");
    assert(await searchDialog.getByRole("option").count() >= 1, "Search did not return a mood/collection result");
    await page.keyboard.press("Escape");
    assert(await page.getByRole("dialog", { name: "FIND YOUR FRAGRANCE" }).count() === 0, "Escape did not close search");
    if (viewport.width > 1120) {
      await page.locator("#store-region").selectOption("bd");
      assert(await page.evaluate(() => localStorage.getItem("naseer-perfumes-region")) === "bd", "Desktop region selection was not persisted");
    } else {
      const mobileMenuButton = page.locator('button[aria-controls="mobile-navigation"]');
      await mobileMenuButton.click();
      await page.waitForFunction(() =>
        document.querySelector('button[aria-controls="mobile-navigation"]')?.getAttribute("aria-expanded") === "true"
      );
      await page.locator(".aura-navbar__mobile-menu").waitFor({ state: "visible" });
      const mobileRegion = page.locator("#store-region-mobile");
      await mobileRegion.waitFor({ state: "visible" });
      const mobileRegionBox = await mobileRegion.boundingBox();
      assert(Boolean(mobileRegionBox && mobileRegionBox.width >= 150 && mobileRegionBox.height >= 36), `Mobile region selector has insufficient visible size at ${viewport.name}: ${JSON.stringify(mobileRegionBox)}`);
      await mobileRegion.selectOption("bd");
      assert(await page.evaluate(() => localStorage.getItem("naseer-perfumes-region")) === "bd", "Mobile region selection was not persisted");
      await page.keyboard.press("Escape");
      assert(await mobileMenuButton.getAttribute("aria-expanded") === "false", "Escape did not close the mobile navigation");
    }

    // Featured products section: card composition, images, actions and animated filters.
    await page.goto(new URL("/", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    const featuredSection = page.locator(".reference-products");
    await featuredSection.scrollIntoViewIfNeeded();
    assert(await featuredSection.getByRole("heading", { name: /Shop by Fragrance/i }).isVisible(), "Reference-style featured products heading is missing");
    assert(await page.locator(".glass-products").count() === 0, "Obsolete glass showcase styles are still in the rendered page");
    assert(await page.locator(".reference-product-card").count() === 3, "Featured products should show all three reference-style fragrance cards");
    const referenceLayout = await featuredSection.evaluate((section) => {
      const cards = [...section.querySelectorAll(".reference-product-card")];
      const filters = section.querySelector(".reference-products__filters");
      const sectionRect = section.getBoundingClientRect();
      const filterRect = filters?.getBoundingClientRect();
      const widths = cards.map((card) => card.getBoundingClientRect().width);
      return {
        columns: getComputedStyle(section.querySelector(".reference-products__grid")).gridTemplateColumns,
        widths,
        filterCenter: filterRect ? filterRect.left + filterRect.width / 2 : 0,
        sectionCenter: sectionRect.left + sectionRect.width / 2,
      };
    });
    assert(referenceLayout.widths.length === 3 && Math.min(...referenceLayout.widths) > 0, "Three reference cards do not have visible widths");
    assert(Math.max(...referenceLayout.widths) - Math.min(...referenceLayout.widths) < 2, "Reference cards are not equal width");
    assert(Math.abs(referenceLayout.filterCenter - referenceLayout.sectionCenter) < 3, "Reference filter pills are not centered");
    for (let index = 0; index < 3; index += 1) {
      const card = page.locator(".reference-product-card").nth(index);
      const image = card.locator(".reference-product-card__image--front");
      assert(await card.locator(".reference-product-card__visual").isVisible(), `Reference product image stage ${index + 1} is not visible`);
      await image.scrollIntoViewIfNeeded();
      await page.waitForFunction(
        (imageIndex) => {
          const target = document.querySelectorAll(".reference-product-card__image--front")[imageIndex];
          return Boolean(target instanceof HTMLImageElement && target.complete && target.naturalWidth > 0);
        },
        index,
        { timeout: 12000 },
      );
      assert(await image.evaluate((element) => element.complete && element.naturalWidth > 0), `Product image ${index + 1} failed to load`);
      assert(await card.locator(".reference-product-card__details h3").isVisible(), `Product title ${index + 1} is missing`);
      assert(await card.locator(".reference-product-card__image-link").isVisible(), `Product details link ${index + 1} is missing`);
      assert(await card.locator(".reference-product-card__actions .add-to-cart-button").isVisible(), `Add-to-bag action ${index + 1} is missing`);
    }
    const allFilter = page.getByRole("button", { name: "All", exact: true });
    assert(await allFilter.getAttribute("aria-pressed") === "true", "All fragrances filter should be initially active");
    const warmFilter = page.getByRole("button", { name: "Amber", exact: true });
    await warmFilter.click();
    await page.waitForFunction(() => document.querySelectorAll(".reference-product-card").length === 1);
    assert(await page.locator(".reference-product-card").count() === 1, "Amber filter did not reduce the grid to one card");
    assert(await warmFilter.getAttribute("aria-pressed") === "true", "Amber filter did not expose its active state");
    await allFilter.click();
    await page.waitForFunction(() => document.querySelectorAll(".reference-product-card").length === 3);
    const woodyFilter = page.getByRole("button", { name: "Woody", exact: true });
    await woodyFilter.click();
    await page.waitForFunction(() => document.querySelectorAll(".reference-product-card").length === 1);
    assert(await woodyFilter.getAttribute("aria-pressed") === "true", "Woody filter did not expose its active state");
    await allFilter.click();
    await page.waitForFunction(() => document.querySelectorAll(".reference-product-card").length === 3);
    const favorite = page.locator(".reference-product-card__favorite").first();
    await favorite.click();
    assert(await favorite.getAttribute("aria-pressed") === "true", "Session favorite did not toggle on");
    await favorite.click();
    assert(await favorite.getAttribute("aria-pressed") === "false", "Session favorite did not toggle off");
    await featuredSection.screenshot({
      path: path.join(outputDir, `home-featured-products--${viewport.name}.png`),
      animations: "disabled",
    });
    
    // The new scent finder replaces the old duplicate fragrance-direction and experience blocks.
    assert(await page.locator(".naseer-fragrance-edit").count() === 0, "Obsolete fragrance-direction block is still rendered after the new scent finder");
    assert(await page.locator(".naseer-experiences").count() === 0, "Obsolete experience-directory block is still rendered on the homepage");
    assert(await page.locator(".naseer-trust-strip").count() === 0, "Obsolete numbered trust strip is still rendered on the homepage");

    // Cinematic scent finder: reference composition, responsive layout, mood selection and quiz hand-off.
    const discoverySection = page.locator(".naseer-scent-reference");
    await discoverySection.scrollIntoViewIfNeeded();
    assert(await discoverySection.getByRole("heading", { name: /Find Your Perfect Scent/i }).isVisible(), "Cinematic scent finder heading is missing");
    assert(await discoverySection.locator(".naseer-scent-reference__bottle-stage").isVisible(), "Large amber bottle stage is missing");
    assert(await discoverySection.locator(".naseer-scent-reference__preview").isVisible(), "Right-side fragrance preview card is missing");
    assert(await discoverySection.locator(".naseer-scent-reference__benefit").count() === 4, "The bottom scent-discovery benefit strip must contain four items");
    assert(await discoverySection.locator(".naseer-scent-reference__moods button").count() === 3, "Scent finder should expose three mood choices");
    assert(await discoverySection.locator(".naseer-scent-reference__moods button[aria-pressed='true']").count() === 1, "Scent finder must have exactly one active mood");

    const imageChecks = [
      ".naseer-scent-reference__bottle-image",
      ".naseer-scent-reference__preview-bottle",
    ];
    for (const selector of imageChecks) {
      await page.waitForFunction((imageSelector) => {
        const image = document.querySelector(imageSelector);
        return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
      }, selector, { timeout: 12000 });
    }

    const freshMood = discoverySection.locator('button[data-mood="aquatic"]');
    await freshMood.click();
    assert(await freshMood.getAttribute("aria-pressed") === "true", "Fresh mood did not become active");
    assert(await discoverySection.getAttribute("data-active-mood") === "aquatic", "Selecting Fresh did not update the mood state");
    await page.waitForFunction(() => {
      const image = document.querySelector(".naseer-scent-reference__preview-bottle");
      return image instanceof HTMLImageElement && image.alt.toLowerCase().includes("fresh aquatic");
    });
    await page.waitForFunction(() => document.querySelector(".naseer-scent-reference__preview-copy strong")?.textContent?.includes("Fresh & Aquatic"));
    assert((await discoverySection.locator(".naseer-scent-reference__preview-copy strong").innerText()).includes("Fresh & Aquatic"), "Fresh mood did not update the preview title");
    const discoveryCta = discoverySection.getByRole("link", { name: /Find my fragrance/i });
    assert(await discoveryCta.getAttribute("href") === "/find-your-scent?mood=aquatic", "Scent finder CTA did not carry the selected mood");

    const floralMood = discoverySection.locator('button[data-mood="floral-woody"]');
    await floralMood.click();
    assert(await floralMood.getAttribute("aria-pressed") === "true", "Floral mood did not become active");
    assert(await discoverySection.getAttribute("data-active-mood") === "floral-woody", "Selecting Floral did not update the mood state");
    await page.waitForFunction(() => document.querySelector(".naseer-scent-reference__preview-copy strong")?.textContent?.includes("Floral & Woody"));
    assert((await discoverySection.locator(".naseer-scent-reference__preview-copy strong").innerText()).includes("Floral & Woody"), "Floral mood did not update the preview title");

    const warmMood = discoverySection.locator('button[data-mood="amber"]');
    await warmMood.click();
    assert(await warmMood.getAttribute("aria-pressed") === "true", "Warm mood did not become active");
    assert(await discoverySection.getAttribute("data-active-mood") === "amber", "Selecting Warm did not update the mood state");
    await page.waitForFunction(() => document.querySelector(".naseer-scent-reference__preview-copy strong")?.textContent?.includes("Warm & Amber"));
    assert((await discoverySection.locator(".naseer-scent-reference__preview-copy strong").innerText()).includes("Warm & Amber"), "Warm mood did not update the preview title");

    const composition = await discoverySection.evaluate((section) => {
      const rect = (selector) => {
        const element = section.querySelector(selector);
        if (!element) return null;
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom, width: bounds.width, height: bounds.height };
      };
      return {
        bottle: rect(".naseer-scent-reference__bottle-stage"),
        finder: rect(".naseer-scent-reference__finder"),
        preview: rect(".naseer-scent-reference__preview"),
        benefits: rect(".naseer-scent-reference__benefits"),
      };
    });
    for (const [name, bounds] of Object.entries(composition)) {
      assert(Boolean(bounds && bounds.width > 0 && bounds.height > 0), `Scent finder ${name} region is not visibly rendered`);
    }
    if (viewport.width > 1040) {
      assert(composition.bottle.right <= composition.finder.left + 3, `Bottle and mood selector overlap at ${viewport.name}`);
      assert(composition.finder.right <= composition.preview.left + 3, `Mood selector and preview overlap at ${viewport.name}`);
    } else if (viewport.width > 680) {
      assert(composition.bottle.bottom <= composition.finder.top + 3, `Tablet scent finder row overlaps at ${viewport.name}`);
      assert(composition.preview.bottom <= composition.finder.top + 3, `Tablet preview row overlaps at ${viewport.name}`);
    }

    await discoverySection.screenshot({
      path: path.join(outputDir, `home-scent-discovery--${viewport.name}.png`),
      animations: "disabled",
    });

    // Reference-matched Brand Story / Our Signature section directly follows the scent finder.
    const signatureSection = page.locator(".naseer-brand-signature");
    await signatureSection.scrollIntoViewIfNeeded();
    assert(await signatureSection.getByRole("heading", { name: /A Fragrance Beyond Time/i }).isVisible(), "Signature story heading is missing");
    assert(await signatureSection.locator(".naseer-brand-signature__stage").isVisible(), "Signature bottle stage is missing");
    assert(await signatureSection.locator(".naseer-brand-signature__feature").count() === 4, "Signature story must render four navigation feature cards");
    assert(await signatureSection.getByRole("link", { name: /Explore Our Story/i }).getAttribute("href") === "/our-story", "Signature story CTA does not point to the story page");
    const signatureStyles = await signatureSection.evaluate((section) => {
      const sectionStyle = getComputedStyle(section);
      const main = section.querySelector(".naseer-brand-signature__main");
      const stage = section.querySelector(".naseer-brand-signature__stage");
      const featureGrid = section.querySelector(".naseer-brand-signature__features");
      return {
        backgroundImage: sectionStyle.backgroundImage,
        backgroundColor: sectionStyle.backgroundColor,
        mainDisplay: main ? getComputedStyle(main).display : "missing",
        mainColumns: main ? getComputedStyle(main).gridTemplateColumns : "missing",
        stageHeight: stage ? getComputedStyle(stage).height : "0px",
        featureColumns: featureGrid ? getComputedStyle(featureGrid).gridTemplateColumns : "missing",
      };
    });
    assert(signatureStyles.backgroundImage !== "none", `Signature story background styling is missing at ${viewport.name}: ${JSON.stringify(signatureStyles)}`);
    assert(signatureStyles.mainDisplay === "grid", `Signature story composition CSS did not load at ${viewport.name}: ${JSON.stringify(signatureStyles)}`);
    assert(signatureStyles.stageHeight !== "0px", `Signature bottle stage has no computed height at ${viewport.name}`);
    const signatureBottle = signatureSection.locator(".naseer-brand-signature__bottle-image");
    await page.waitForFunction(() => {
      const image = document.querySelector(".naseer-brand-signature__bottle-image");
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    }, null, { timeout: 12000 });
    assert(await signatureBottle.evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0), "Signature bottle image failed to load");

    const sectionOrder = await page.evaluate(() => {
      const scent = document.querySelector(".naseer-scent-reference");
      const story = document.querySelector(".naseer-brand-signature");
      const gifting = document.querySelector(".naseer-discovery-gifting");
      return Boolean(scent && story && gifting && scent.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING && story.compareDocumentPosition(gifting) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert(sectionOrder, "Homepage order must be Scent Finder, Signature Story, then Discovery & Gifting");

    const signatureLayout = await signatureSection.evaluate((section) => {
      const bounds = (selector) => {
        const element = section.querySelector(selector);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      return {
        copy: bounds(".naseer-brand-signature__copy"),
        stage: bounds(".naseer-brand-signature__stage"),
        featureGrid: bounds(".naseer-brand-signature__features"),
        gridColumns: getComputedStyle(section.querySelector(".naseer-brand-signature__features")).gridTemplateColumns.split(" ").length,
      };
    });
    for (const [name, bounds] of Object.entries({ copy: signatureLayout.copy, stage: signatureLayout.stage, featureGrid: signatureLayout.featureGrid })) {
      assert(Boolean(bounds && bounds.width > 0 && bounds.height > 0), `Signature story ${name} region is not visible at ${viewport.name}`);
    }
    if (viewport.width > 760) {
      assert(signatureLayout.copy.right <= signatureLayout.stage.left + 5, `Signature copy and bottle stage overlap at ${viewport.name}`);
      assert(signatureLayout.gridColumns === 4, `Signature feature cards should be a four-column row at ${viewport.name}`);
    } else {
      assert(signatureLayout.gridColumns === 2, `Signature feature cards should become a two-column grid at ${viewport.name}`);
    }
    for (let index = 0; index < 4; index += 1) {
      const featureLink = signatureSection.locator(".naseer-brand-signature__feature-link").nth(index);
      assert(await featureLink.isVisible(), `Signature feature link ${index + 1} is missing`);
      assert(Boolean(await featureLink.getAttribute("href")), `Signature feature link ${index + 1} is missing a destination`);
    }
    await signatureSection.screenshot({
      path: path.join(outputDir, `home-brand-signature--${viewport.name}.png`),
      animations: "disabled",
    });

    // Cinematic Discovery Set & Gifting showcase: exact content, links, images and layout.
    const giftingSection = page.locator(".naseer-discovery-gifting");
    await giftingSection.scrollIntoViewIfNeeded();
    assert(await giftingSection.getByRole("heading", { name: /Discover something worth remembering/i }).isVisible(), "Discovery & Gifting heading is missing");
    assert(await giftingSection.locator(".naseer-discovery-card").count() === 1, "Discovery Set concept card is missing");
    assert(await giftingSection.locator(".naseer-gifting-card").count() === 1, "Gifting concept card is missing");
    assert(await giftingSection.locator(".naseer-discovery-gifting__benefit").count() === 4, "Discovery & Gifting benefit strip must contain four items");
    assert((await giftingSection.locator(".naseer-discovery-card__status").innerText()).includes("IN DEVELOPMENT"), "Discovery Set availability must remain clearly marked as pending");
    assert((await giftingSection.locator(".naseer-gifting-card__status").innerText()).includes("ENQUIRE"), "Gifting options must not imply confirmed availability");
    assert(await giftingSection.locator(".naseer-discovery-card__link").getAttribute("href") === "/contact", "Discovery Set enquiry should link to contact");
    assert(await giftingSection.locator(".naseer-gifting-card__link").getAttribute("href") === "/contact", "Gifting enquiry should link to contact");

    const giftBottle = giftingSection.locator(".naseer-gifting-card__bottle-image");
    await page.waitForFunction(() => {
      const image = document.querySelector(".naseer-gifting-card__bottle-image");
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    }, null, { timeout: 12000 });
    assert(await giftBottle.evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0), "Gifting bottle image failed to load");

    const giftingStyles = await giftingSection.evaluate((section) => {
      const cardGrid = section.querySelector(".naseer-discovery-gifting__grid");
      const firstCard = section.querySelector(".naseer-discovery-card");
      const visual = section.querySelector(".naseer-discovery-card__visual");
      const glow = visual?.querySelector(".naseer-discovery-card__visual-glow");
      const orbit = visual?.querySelector(".naseer-discovery-card__visual-orbit");
      return {
        backgroundImage: getComputedStyle(section).backgroundImage,
        gridDisplay: cardGrid ? getComputedStyle(cardGrid).display : "missing",
        gridColumns: cardGrid ? getComputedStyle(cardGrid).gridTemplateColumns.split(" ").length : 0,
        cardColumns: firstCard ? getComputedStyle(firstCard).gridTemplateColumns.split(" ").length : 0,
        visualHeight: visual ? getComputedStyle(visual).height : "0px",
        glowPosition: glow ? getComputedStyle(glow).position : "missing",
        orbitPosition: orbit ? getComputedStyle(orbit).position : "missing",
      };
    });
    assert(giftingStyles.backgroundImage !== "none", `Discovery & Gifting cinematic background CSS did not load at ${viewport.name}`);
    assert(giftingStyles.gridDisplay === "grid", `Discovery & Gifting layout CSS did not load at ${viewport.name}`);
    assert(giftingStyles.visualHeight !== "0px", `Discovery Set visual stage has no computed height at ${viewport.name}`);
    assert(giftingStyles.glowPosition === "absolute", `Discovery Set glow layer positioning was overridden at ${viewport.name}`);
    assert(giftingStyles.orbitPosition === "absolute", `Discovery Set orbit layer positioning was overridden at ${viewport.name}`);
    if (viewport.width > 1040) {
      assert(giftingStyles.gridColumns === 2, `Discovery & Gifting should show two side-by-side showcase cards at ${viewport.name}`);
      assert(giftingStyles.cardColumns === 2, `Discovery Set card should split visual and copy columns at ${viewport.name}`);
    }
    if (viewport.width <= 620) {
      assert(giftingStyles.cardColumns === 1, `Discovery & Gifting cards should stack vertically on mobile at ${viewport.name}`);
    }
    await giftingSection.screenshot({
      path: path.join(outputDir, `home-discovery-gifting--${viewport.name}.png`),
      animations: "disabled",
    });

    // Complete the four-step scent quiz and validate both recommendation paths.
    await page.goto(new URL("/find-your-scent?mood=aquatic", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Everyday" }).click();
    await page.getByRole("button", { name: "CONTINUE" }).click();
    await page.getByRole("button", { name: "Summer" }).click();
    await page.getByRole("button", { name: "CONTINUE" }).click();
    assert(await page.getByRole("button", { name: "Fresh & Aquatic" }).getAttribute("aria-pressed") === "true", "Selected mood from the homepage was not prefilled in the quiz");
    await page.getByRole("button", { name: "Warm & Amber" }).click();
    await page.getByRole("button", { name: "CONTINUE" }).click();
    await page.getByRole("button", { name: "Soft" }).click();
    const seeResultsButton = page.getByRole("button", { name: "SEE MY RESULTS" });
    await seeResultsButton.waitFor({ state: "visible" });
    await seeResultsButton.click();
    const quizResultsHeading = page.locator("#scent-quiz-results-heading");
    await quizResultsHeading.waitFor({ state: "visible", timeout: 10000 });
    const resultCards = page.locator(".scent-quiz-result-card");
    await resultCards.nth(1).waitFor({ state: "visible", timeout: 10000 });
    assert(await resultCards.count() === 2, "Quiz did not show a primary and alternate suggestion");

    // Newsletter preview endpoint must not claim that an actual subscription was stored.
    const newsletterResponse = await page.evaluate(async () => {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "qa@example.com" }),
      });
      return { status: response.status, body: await response.json() };
    });
    assert(newsletterResponse.status === 202 && newsletterResponse.body.subscriptionActive === false, "Newsletter preview endpoint did not clearly remain disconnected");

    // Mobile full-screen menu and Escape behavior.
    if (viewport.width <= 1120) {
      await page.goto(new URL("/", baseUrl).toString(), { waitUntil: "domcontentloaded" });
      const menuButton = page.locator('button[aria-controls="mobile-navigation"]');
      await menuButton.click();
      assert(await menuButton.getAttribute("aria-expanded") === "true", "Mobile menu failed to open");
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector('button[aria-controls="mobile-navigation"]')?.getAttribute("aria-expanded") === "false");
    }

    // Confirm a visible keyboard focus outline is retained.
    await page.goto(new URL("/collection", baseUrl).toString(), { waitUntil: "domcontentloaded" });
    await page.keyboard.press("Tab");
    const focusStyle = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement)) return null;
      const style = getComputedStyle(element);
      return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
    });
    assert(Boolean(focusStyle && focusStyle.outlineStyle !== "none" && focusStyle.outlineWidth !== "0px"), "Keyboard focus indicator is not visible");

    assert(pageErrors.length === 0, `Browser runtime errors at ${viewport.name}: ${pageErrors.join(" | ")}`);
    assert(failedResponses.length === 0, `Server errors at ${viewport.name}: ${failedResponses.join(" | ")}`);

    results.push({
      type: "interaction",
      viewport: viewport.name,
      passed: true,
      checks: ["gallery views and zoom", "Product JSON-LD publication gate", "cart persistence and drawer", "search", "region selection", "collection filter", "scent quiz", "newsletter preview", "keyboard focus", "runtime errors"],
    });
    await context.close();
  }

  // Bundle report: total generated JavaScript and largest first-load JS chunks.
  const staticDir = path.resolve(".next/static");
  const bundleTotals = await directoryBytes(staticDir);
  const chunkFiles = [];
  async function collectChunks(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) await collectChunks(full);
      else if (entry.name.endsWith(".js")) {
        const info = await stat(full);
        chunkFiles.push({ file: path.relative(staticDir, full), bytes: info.size });
      }
    }
  }
  await collectChunks(staticDir);
  chunkFiles.sort((a, b) => b.bytes - a.bytes);

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl,
    result: "passed",
    assetsChecked: assetResults.length,
    routesChecked: routes,
    viewportsChecked: viewports,
    screenshots: viewportResults.length,
    assetResults,
    seoChecks,
    viewportResults,
    interactionResults: results,
    bundle: {
      generatedStaticBytes: bundleTotals.bytes,
      fileCount: bundleTotals.files,
      javascriptChunkCount: chunkFiles.length,
      largestJavaScriptChunks: chunkFiles.slice(0, 12),
    },
    warnings,
  };

  await writeFile(path.join(outputDir, "report.json"), JSON.stringify(report, null, 2));
  await writeFile(path.join(outputDir, "bundle-report.json"), JSON.stringify(report.bundle, null, 2));
  console.log(JSON.stringify({
    result: report.result,
    routes: routes.length,
    viewports: viewports.length,
    screenshots: report.screenshots,
    assets: assetResults.length,
    bundle: report.bundle,
    warnings,
  }, null, 2));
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
