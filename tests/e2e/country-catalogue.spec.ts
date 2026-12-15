import { expect, test } from "@playwright/test";

test.skip(process.env.STORE_FOUNDATION_E2E !== "1" || (process.env.RAFAL_MOCK_UAE_STATUS ?? "live") !== "live",
  "Requires the live UAE catalogue fixture");
test.setTimeout(120_000);

test.beforeEach(async ({ context }) => {
  await context.addCookies([
    { name: "rafal_guest_city_id_SA", value: "1", url: "http://localhost:3100" },
    { name: "rafal_guest_city_id_AE", value: "101", url: "http://localhost:3100" },
  ]);
});

test("representative Home fixtures preserve shared sections across stores and languages", async ({ page }, info) => {
  for (const prefix of ["sa-ar", "sa-en", "ae-ar", "ae-en"]) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/${prefix}`);
    await expect(page.locator("html")).toHaveAttribute("dir", prefix.endsWith("ar") ? "rtl" : "ltr");
    await expect(page.locator('img[src*="editorial-placeholder"]')).toHaveCount(prefix === "sa-en" ? 4 : prefix === "ae-en" ? 3 : 0);
    await expect(page.getByText(prefix.endsWith("ar") ? "عميل تجريبي 1" : "Demo customer 1", { exact: true })).toBeVisible();
    await expect(page.locator('img[src*="loyalty-banner"]')).toHaveCount(prefix === "sa-ar" ? 1 : 0);
    // Trigger the established below-fold progressive reveals before capture.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) {
        window.scrollTo(0, y); await new Promise((resolve) => setTimeout(resolve, 80));
      }
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: info.outputPath(`${prefix}-home-desktop.png`), fullPage: true, caret: "initial" });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${prefix}-home-mobile.png`), fullPage: true, caret: "initial" });
  }
});

test("Country mock carts are isolated and product language switching preserves scope", async ({ page, request }, info) => {
  for (const locale of ["ar-SA", "en-SA"]) {
    expect((await request.get(`/api/cart?locale=${locale}`)).status()).toBe(200);
    expect((await request.get(`/api/cart?locale=${locale}&cityId=1`)).status()).toBe(200);
  }
  expect((await request.get("/api/cart?locale=en-AE")).status()).toBe(200);
  expect((await request.post("http://127.0.0.1:3101/cart/items", { data: {} })).status()).toBe(422);
  const warnings: string[] = [];
  page.on("console", (message) => { if (/hydrat/i.test(message.text())) warnings.push(message.text()); });
  await page.goto("/ae-en/products/silver-name-necklace");
  await page.getByRole("button", { name: /change.*location/i }).click();
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page).toHaveURL(/\/ae-ar\/products\/silver-name-necklace$/);
  expect((await page.context().cookies()).find(({ name }) => name === "rafal_guest_city_id_AE")?.value).toBe("101");
  await expect(page.getByRole("heading", { name: "سلسلة فضة بالاسم", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "سلسلة فضة بالاسم", exact: true })).toBeVisible();
  await info.attach("hydration-warnings", { body: JSON.stringify(warnings, null, 2), contentType: "application/json" });
  expect(warnings).toEqual([]);
});

test("shared PDP prices, localized sale, and UAE purchase controls", async ({ page }) => {
  await page.goto("/sa-en/products/silver-name-necklace");
  await expect(page.getByRole("heading", { name: "Silver name necklace", exact: true })).toBeVisible();
  await expect(page.getByText(/SAR\s+161\.00/).first()).toBeVisible();
  await page.goto("/ae-en/products/silver-name-necklace");
  await expect(page.getByText(/AED\s+157\.50/).first()).toBeVisible();
  await expect(page.getByText("Price includes value-added tax", { exact: true })).toHaveCount(
    process.env.RAFAL_MOCK_UAE_ZERO_VAT === "1" ? 0 : 1,
  );
  await expect(page.getByText("Online purchasing is not available in this store yet.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add to cart", exact: true }).first()).toBeDisabled();
  await expect(page.getByText(/SAR\s+161\.00/)).toHaveCount(0);
  await page.goto("/ae-en/products/heart-necklace");
  await expect(page.locator("del").filter({ hasText: /AED\s+150\.00/ }).first()).toBeVisible();
  await expect(page.getByText(/AED\s+120\.00/).first()).toBeVisible();
  await page.goto("/sa-en/products/heart-necklace");
  await expect(page.getByText(/SAR\s+140\.00/).first()).toBeVisible();
  await expect(page.locator("del").filter({ hasText: /AED/ })).toHaveCount(0);
});

test("country-unavailable PDP, discovery filters, and city assortment", async ({ page }) => {
  await page.goto("/ae-en/products/saudi-edition");
  await expect(page.getByRole("heading", { name: /not available in United Arab Emirates/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Similar products available/ })).toBeVisible();
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await page.goto("/ae-en/search?q=missing-uae-price", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/ae-en\/products\?search=missing-uae-price$/);
  await expect(page.getByRole("link", { name: "Silver bracelet", exact: true })).toHaveCount(0);
  await page.goto("/ae-en/products/unsupported-uae-rule");
  await expect(page.getByRole("heading", { name: /not available in United Arab Emirates/ })).toBeVisible();
  await page.goto("/ae-en/products/dubai-edition");
  await expect(page.getByRole("heading", { name: "سلسلة إصدار دبي" })).toBeVisible();
  await page.context().addCookies([{ name: "rafal_guest_city_id_AE", value: "102", url: "http://localhost:3100" }]);
  await page.reload();
  await expect(page.getByRole("heading", { name: /not available in United Arab Emirates/ })).toBeVisible();
  await page.goto("/ae-en/checkout");
  await expect(page).toHaveURL(/\/ae-en\/checkout$/);
  await expect(page.getByRole("heading", { name: "Checkout", exact: true })).toBeVisible();
});

test("regional SEO, English artwork fallback and mobile RTL catalogue", async ({ page }) => {
  const cartRequests: string[] = [];
  const captureWarnings: string[] = [];
  page.on("console", (message) => { if (/caret-color/.test(message.text())) captureWarnings.push(message.text()); });
  page.on("request", (request) => { if (/\/api\/cart(?:\?|$)/.test(request.url())) cartRequests.push(request.url()); });
  await page.goto("/ae-en/products/silver-name-necklace");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100/ae-en/products/silver-name-necklace");
  await expect(page.locator('link[rel="alternate"][hreflang="ar-AE"]')).toHaveAttribute("href", /\/ae-ar\/products\/silver-name-necklace$/);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "test-results/uae-pdp-desktop.png", fullPage: true, caret: "initial" });
  const structured = await page.locator('script[type="application/ld+json"]').allTextContents();
  const productSchema = structured.map(value => JSON.parse(value)).find(value => value["@type"] === "Product");
  expect(productSchema.offers.priceCurrency).toBe("AED");
  expect(productSchema.offers.lowPrice).toBe(157.5);
  await expect(page.getByText(/Tabby|Tamara|loyalty points/i)).toHaveCount(0);
  expect(cartRequests.every(url => new URL(url).searchParams.get("locale") === "en-AE")).toBe(true);
  await page.goto("/ae-en");
  await expect(page.locator('img[src*="hero-01"]')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ae-ar/products/silver-name-necklace");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "سلسلة فضة بالاسم", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/uae-pdp-mobile.png", fullPage: true, caret: "initial" });
  await page.goto("/ae-ar/products/saudi-edition");
  await expect(page.getByRole("heading", { name: /هذا المنتج غير متوفر/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/uae-unavailable-mobile.png", fullPage: true, caret: "initial" });
  expect(captureWarnings).toEqual([]);
});

test("paused stores disappear from product alternates and direct shopper routes", async ({ page, request }) => {
  const headers = { Authorization: "Bearer rafal-local-staff-2" };
  const root = "http://127.0.0.1:3101/dashboard/countries/AE";
  try {
    expect((await request.post(`${root}/pause`, { headers, data: { reason: "Planned store maintenance" } })).ok()).toBe(true);
    await page.goto("/sa-en/products/silver-name-necklace");
    await expect(page.locator('link[rel="alternate"][hreflang$="-AE"]')).toHaveCount(0);
    await page.goto("/ae-en/products/silver-name-necklace");
    await expect(page).toHaveURL(/\/sa-en\?store-notice=paused$/);
  } finally {
    await request.post(`${root}/resume`, { headers, data: {} });
  }
});

test("dashboard sale and eligibility changes reach the rendered PDP", async ({ page, request }) => {
  const headers = { Authorization: "Bearer rafal-local-staff-2", "X-Country-Code": "AE" };
  const root = "http://127.0.0.1:3101/dashboard/products/101";
  try {
    expect((await request.put(`${root}/country-sale-price`, { headers, data: { sale_price: "145.00", sale_expires_at: null } })).ok()).toBe(true);
    await page.goto("/ae-en/products/silver-name-necklace");
    await expect(page.getByText(/AED\s+145\.00/).first()).toBeVisible();
    await page.goto("/sa-en/products/silver-name-necklace");
    await expect(page.getByText(/SAR\s+161\.00/).first()).toBeVisible();
    expect((await request.put(`${root}/country-availability`, { headers, data: { mode: "specific", country_codes: ["SA"] } })).ok()).toBe(true);
    await page.goto("/ae-en/products/silver-name-necklace");
    await expect(page.getByRole("heading", { name: /not available in United Arab Emirates/ })).toBeVisible();
  } finally {
    await request.put(`${root}/country-availability`, { headers, data: { mode: "all" } });
    await request.put(`${root}/country-sale-price`, { headers, data: { sale_price: null, sale_expires_at: null } });
  }
});
test("catalogue price drafts and history work at storefront breakpoints", async ({ page }) => {
  for (const language of ["ar", "en"]) {
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/sa-${language}/products?min_price=0.001&sort=newest`);
      await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
      const minimum = page.getByRole("textbox", { name: language === "ar" ? "من" : "From", exact: true });
      if (width < 768) {
        await page.getByRole("button", { name: language === "ar" ? "تصفية المنتجات" : "Filter products", exact: true }).click();
        await minimum.fill("5");
        await page.keyboard.press("Escape");
        expect(new URL(page.url()).searchParams.get("min_price")).toBe("0.001");
        await page.getByRole("button", { name: language === "ar" ? "تصفية المنتجات" : "Filter products", exact: true }).click();
      }
      await expect(minimum).toHaveValue("0.001");
      await minimum.fill("1.230");
      await minimum.press("Enter");
      await expect(page).toHaveURL(/min_price=1\.230&sort=newest/);
      await page.goBack();
      await expect(page).toHaveURL(/min_price=0\.001&sort=newest/);
      await page.goForward();
      await expect(page).toHaveURL(/min_price=1\.230&sort=newest/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
});
