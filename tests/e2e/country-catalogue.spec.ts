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

test("shared PDP prices, localized sale, and UAE purchase restriction", async ({ page }) => {
  await page.goto("/sa-en/products/silver-name-necklace");
  await expect(page.getByRole("heading", { name: "Silver name necklace", exact: true })).toBeVisible();
  await expect(page.getByText(/SAR\s+161\.00/).first()).toBeVisible();
  await page.goto("/ae-en/products/silver-name-necklace");
  await expect(page.getByText(/AED\s+157\.50/).first()).toBeVisible();
  await expect(page.getByText("Price includes value-added tax", { exact: true })).toHaveCount(
    process.env.RAFAL_MOCK_UAE_ZERO_VAT === "1" ? 0 : 1,
  );
  await expect(page.getByText("Online purchasing is not available in this store yet.")).toBeVisible();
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
  await expect(page).toHaveURL(/\/ae-en\?store-notice=foundation$/);
});
