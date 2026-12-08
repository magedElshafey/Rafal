import { expect, test } from "@playwright/test";

test.skip(process.env.STORE_FOUNDATION_E2E !== "1", "Uses the opt-in country mock.");
const status = process.env.RAFAL_MOCK_UAE_STATUS ?? "live";
const detected = process.env.RAFAL_MOCK_IP_COUNTRY ?? "AE";

test("root suggests a live store and Saudi legacy links preserve the deep link", async ({ page, request }) => {
  const legacy = await request.get("/en/contact?origin=test", { maxRedirects: 0 });
  expect(legacy.status()).toBe(308);
  expect(legacy.headers().location).toContain("/sa-en/contact?origin=test");
  await page.goto("/");
  await expect(page.getByRole("radio", { checked: true })).toHaveAttribute("value", status === "live" && detected === "AE" ? "AE" : "SA");
  if (status !== "live") await expect(page.locator('input[value="AE"]')).toHaveCount(0);
  if (status === "live" && detected === "AE") {
    await page.goto("/sa-ar");
    await expect(page.getByRole("radio", { checked: true })).toHaveAttribute("value", "SA");
  }
});

test("explicit UAE route wins and language stays in the store", async ({ page }) => {
  await page.goto("/ae-ar");
  if (status !== "live") {
    const notice = status === "paused" ? "paused" : "unavailable";
    await expect(page).toHaveURL(new RegExp(`/sa-ar\\?store-notice=${notice}$`));
    await expect(page.getByRole("status").filter({ hasText: status === "paused" ? "متوقف مؤقتاً" : "غير متاح حالياً" })).toBeAttached();
    return;
  }
  await expect(page.getByRole("radio", { checked: true })).toHaveAttribute("value", "AE");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(/\/ae-en$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en-AE");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  const cart = await page.request.get("/api/cart?locale=en-AE");
  expect(cart.status()).toBe(403);
  await page.goto("/ae-en/checkout");
  await expect(page).toHaveURL(/\/ae-en\?store-notice=foundation$/);
});

test("confirm and cancel preserve independent cart cookies and the shared session", async ({ page, context }) => {
  test.skip(status !== "live");
  await context.addCookies([
    { name: "rafal_cart_token", value: "legacy-sa", url: "http://localhost:3100", httpOnly: true },
    { name: "rafal_cart_token_AE", value: "mock-ae-cart", url: "http://localhost:3100", httpOnly: true },
    { name: "rafal_auth_access_token", value: "mock-session-cookie", url: "http://localhost:3100", httpOnly: true },
  ]);
  await page.goto("/sa-en");
  const city = () => page.getByRole("combobox", { name: "City", exact: true });
  await city().selectOption({ label: "Riyadh" });
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const open = () => page.getByRole("button", { name: /change.*location/i }).click();
  async function chooseUae() {
    await open();
    await page.locator('input[value="AE"]').check();
    await expect(page.getByRole("button", { name: "Confirm", exact: true })).toBeDisabled();
    await city().selectOption({ label: "Dubai" });
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
  }
  await chooseUae();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL(/\/sa-en$/);
  const cancelled = Object.fromEntries((await context.cookies()).map(({ name, value }) => [name, value]));
  expect(cancelled.rafal_store_preference).toBe("en-SA");
  expect(cancelled.rafal_guest_city_id_AE).toBeUndefined();
  await chooseUae();
  await page.getByRole("button", { name: "Switch", exact: true }).click();
  await expect(page).toHaveURL(/\/ae-en$/);
  await expect(page.getByRole("button", { name: /change.*location/i })).toContainText("Dubai");
  await expect(page.getByText("United Arab Emirates", { exact: true }).first()).toBeVisible();
  const values = Object.fromEntries((await context.cookies()).map(({ name, value }) => [name, value]));
  expect(values.rafal_cart_token_SA).toBe("legacy-sa");
  expect(values.rafal_cart_token_AE).toBe("mock-ae-cart");
  expect(values.rafal_auth_access_token).toBe("mock-session-cookie");
  await page.goto("/");
  await expect(page).toHaveURL(/\/ae-en$/);
  await expect(page.getByRole("button", { name: /change.*location/i })).toContainText("Dubai");
  await page.getByRole("combobox", { name: /^language$/i }).selectOption("ar-AE");
  await expect(page).toHaveURL(/\/ae-ar$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/ae-ar$/);
  await page.goto("/sa-en");
  await expect(page.getByRole("button", { name: /change.*location/i })).toContainText("Riyadh");
});

test("mobile picker recovers from a failed city read and rejects a city from another store", async ({ page, context }) => {
  test.skip(status !== "live");
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addCookies([{ name: "rafal_guest_city_id_AE", value: "1", url: "http://localhost:3100" }]);
  let failed = false;
  await page.route("**/ae-en", (route) => {
    if (!failed && route.request().method() === "POST" && route.request().headers()["next-action"]) {
      failed = true;
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/ae-en");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Confirm", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Try again" }).click();
  const city = dialog.getByRole("combobox", { name: "City" });
  await expect(city.getByRole("option", { name: "Dubai" })).toBeAttached();
  await expect(city.getByRole("option", { name: "Riyadh" })).toHaveCount(0);
  await dialog.locator('input[value="SA"]').check();
  await dialog.locator('input[value="AE"]').check();
  await expect(city.getByRole("option", { name: "Dubai" })).toBeAttached();
  await expect(city.getByRole("option", { name: "Riyadh" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Confirm", exact: true })).toBeDisabled();
});
