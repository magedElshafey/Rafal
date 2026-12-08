import { expect, test } from "@playwright/test";

test.skip(process.env.STORE_FOUNDATION_E2E !== "1", "Shared multi-country fixture required");
test.setTimeout(120_000);

test("shared verified phone, country addresses and historical orders", async ({ page, context, request }, info) => {
  await context.addCookies([
    { name: "rafal_auth_access_token", value: "rafal-local-customer-901", url: "http://localhost:3100", httpOnly: true },
    { name: "rafal_guest_city_id_SA", value: "1", url: "http://localhost:3100" },
    { name: "rafal_guest_city_id_AE", value: "101", url: "http://localhost:3100" },
  ]);
  await page.goto("/ae-en/account/profile");
  await expect(page.locator('input[type="tel"]')).toHaveAttribute("readonly", "");
  await expect(page.locator('input[type="tel"]')).toHaveValue("501234567");
  await expect(page.getByText("+966", { exact: true })).toBeVisible();
  await page.goto("/ae-en/account/addresses");
  await expect(page.getByText("Demo home", { exact: true }).first()).toBeVisible();
  await page.goto("/ae-en/account/orders");
  await expect(page.getByText(/AED/).first()).toBeVisible();
  await page.getByRole("link", { name: /Saudi Arabia/ }).click();
  await expect(page).toHaveURL(/\/ae-en\/account\/orders\?.*country=SA/);
  await expect(page.getByText(/SAR/).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("ae-en-sa-history.png"), fullPage: true, caret: "initial" });
  await page.goto("/ae-en/account/wishlist");
  await expect(page.getByText("Unavailable in the UAE", { exact: true }).first()).toBeVisible();
  const headers = { Authorization: "Bearer rafal-local-customer-901", "X-Country-Code": "AE" };
  expect((await request.post("http://127.0.0.1:3101/cart/items", { headers,
    data: { city_id: 101, product_variant_id: 1010, quantity: 1, personalization_text: "Demo" },
  })).ok()).toBe(true);
  await page.goto("/ae-en/checkout");
  await expect(page.getByText("Loyalty points can only be used in the Saudi store.", { exact: true })).toBeVisible();
});

test("UAE purchase, country cart restoration and checkout methods", async ({ page, context }, info) => {
  await context.addCookies([
    { name: "rafal_guest_city_id_AE", value: "101", url: "http://localhost:3100" },
    { name: "rafal_guest_city_id_SA", value: "1", url: "http://localhost:3100" },
  ]);
  const warnings: string[] = [];
  page.on("console", message => { if (/hydration|hydrated|didn't match/i.test(message.text())) warnings.push(message.text()); });
  await page.goto("/ae-en/products/silver-name-necklace");
  await page.locator('input[maxlength="15"]').fill("Demo");
  const add = page.getByRole("button", { name: "Add to cart", exact: true }).first();
  await expect(add).toBeEnabled();
  await add.click();
  await expect.poll(async () => (await context.cookies()).some(cookie => cookie.name.includes("cart") && cookie.value.includes("AE"))).toBe(true);
  await page.goto("/ae-en/cart");
  await expect(page.getByText(/AED/).first()).toBeVisible();
  await page.goto("/sa-en/cart");
  await expect(page.getByText(/AED/)).toHaveCount(0);
  await page.goto("/ae-en/cart");
  await expect(page.getByText(/AED/).first()).toBeVisible();
  await page.goto("/ae-en/checkout");
  await expect(page.locator("#checkout-payment").getByText("Credit card", { exact: true })).toBeVisible();
  await expect(page.getByText(/Mada|مدى/)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("ae-en-checkout.png"), fullPage: true, caret: "initial" });
  const destination = { kind: "one-time-address", address: { recipientName: "Demo", recipientPhone: "+971501234567", cityId: 101, district: "Demo district", streetDetails: "Demo street" } };
  const quote = await context.request.post("/api/checkout/quote?locale=en-AE", { data: { destination } });
  expect(quote.status(), await quote.text()).toBe(200);
  const place = await context.request.post("/api/checkout/place?locale=en-AE", { data: {
    destination, shippingMethodId: 101, paymentMethod: "card", buyer: { kind: "guest", name: "Demo Buyer", email: "demo@example.invalid", phone: "+971501234567" },
  } });
  expect(place.status(), await place.text()).toBe(200);
  const placed = await place.json();
  expect(placed.kind).toBe("confirmed");
  expect(placed.money.currency).toBe("AED");
  expect(warnings).toEqual([]);
});

test("UAE phone OTP completes the existing verified-profile flow", async ({ page, context }, info) => {
  await context.addCookies([{ name: "rafal_guest_city_id_AE", value: "101", url: "http://localhost:3100" }, { name: "rafal_guest_city_id_SA", value: "1", url: "http://localhost:3100" }]);
  await page.goto("/ae-en/login");
  await expect(page.locator("select")).toHaveValue("AE");
  await page.locator("#auth-phone").fill("501234567");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/login\/verify/, { timeout: 30_000 });
  await page.locator("#auth-otp").fill("123456");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/register/, { timeout: 30_000 });
  await expect(page.locator("#mobile-number")).toHaveAttribute("readonly", "");
  await expect(page.getByText("+971", { exact: true })).toBeVisible();
  await page.locator("#first-name").fill("Demo");
  await page.locator("#last-name").fill("Customer");
  await page.locator("#accept-terms").click();
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/register/, { timeout: 30_000 });
  await page.goto("/sa-ar/account/profile");
  await expect(page.locator('input[type="tel"]')).toHaveAttribute("readonly", "");
  await expect(page.getByText("+971", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("sa-ar-verified-uae-phone-mobile.png"), fullPage: true, caret: "initial" });
});
