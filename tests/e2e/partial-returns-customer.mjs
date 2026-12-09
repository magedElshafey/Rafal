import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const cod = process.argv.includes("--cod"), site = "http://localhost:3108";
const mock = spawn(process.execPath, ["scripts/storefront-mock.mjs"], { stdio: ["ignore", "pipe", "pipe", "ipc"], env: { ...process.env, NODE_ENV: "development", RAFAL_MOCK_PORT: "0", RAFAL_MOCK_ORIGINS: site, RAFAL_RETURN_TENDER: cod ? "cod" : "online" } });
let next, browser, guestFixture;
const waitOutput = (child, regex) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error("Startup timeout")), 60000);
  child.stdout.on("data", chunk => { const match = String(chunk).match(regex); if (match) { clearTimeout(timeout); resolve(match[0]); } });
  child.on("error", reject); child.on("exit", code => reject(new Error(`Process exited ${code}`)));
});
try {
  const base = await waitOutput(mock, /http:\/\/127\.0\.0\.1:\d+/);
  next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "localhost", "--port", "3108"], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "development", PATH: dirname(process.execPath) + ";" + process.env.PATH, SITE_URL: site, API_BASE_URL: base, NEXT_PUBLIC_API_BASE_URL: base, RAFAL_MULTI_COUNTRY: "1", RAFAL_MULTI_COUNTRY_MOCK: "1", RAFAL_RETURN_GUEST_FIXTURE: "1", RAFAL_MAP_E2E: "1", USE_MOCK_API: "false", USE_MOCK_AUTH: "false", NEXT_TELEMETRY_DISABLED: "1" } });
  next.stderr.on("data", chunk => process.stderr.write(chunk));
  await waitOutput(next, /Ready/);
  browser = await chromium.launch({ headless: true });
  const artifacts = join(tmpdir(), "rafal-phase08-customer");
  await mkdir(artifacts, { recursive: true });
  if (!process.argv.includes("--guest-only")) {
  const customer = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await customer.addCookies([{ name: "rafal_auth_access_token", value: "rafal-local-customer-901", url: site, httpOnly: true, sameSite: "Lax" }]);
  await customer.addCookies([{ name: "rafal_guest_city_id_SA", value: "1", url: site }]);
  const page = await customer.newPage(); page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(120000);
  page.on("pageerror", error => console.error("BROWSER", error.message));
  page.on("response", async response => { if (response.url().includes("/return-evidence") && response.status() >= 400) console.error("Evidence error", response.status(), await response.text()); });
  // Compile the dedicated dev-only boundary before measuring upload behavior.
  await customer.request.get(`${site}/api/orders/RF-10517/return-evidence/999`, { headers: { "Accept-Language": "en-SA" }, timeout: 120000 });
  await page.goto(`${site}/sa-en/account/orders/RF-10517/returns/new`, { waitUntil: "networkidle", timeout: 120000 });
  await page.getByRole("heading", { name: "Return request — RF-10517" }).waitFor();
  await page.getByRole("checkbox", { name: "Select all products", exact: true }).check();
  for (const [name, quantity] of [["X", "5"], ["Y", "2"]]) {
    assert.equal(await page.getByRole("checkbox", { name: `Select Synthetic ${name}`, exact: true }).isChecked(), true);
    assert.equal(await page.getByRole("region", { name: `Synthetic ${name}`, exact: true }).locator("output").textContent(), quantity);
  }
  await page.getByRole("checkbox", { name: "Select all products", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Select Synthetic X", exact: true }).check();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Decrease quantity for Synthetic X" }).click();
  await page.getByLabel("Return reason", { exact: true }).first().selectOption("no_longer_needed");
  await page.getByText(/162\.00/).first().waitFor();
  await page.getByRole("checkbox", { name: "Select Synthetic Y", exact: true }).check();
  await page.getByRole("button", { name: "Decrease quantity for Synthetic Y" }).click();
  const reasons = await page.getByLabel("Return reason", { exact: true }).last().locator("option").evaluateAll(options => options.map(o => o.value).filter(Boolean));
  assert.deepEqual(reasons, ["damaged", "not_as_described", "engraving_error"]);
  await page.getByLabel("Return reason", { exact: true }).last().selectOption("engraving_error");
  await page.getByText(/297\.00/).first().waitFor();
  if (cod) {
    await page.getByLabel("Saudi IBAN", { exact: true }).fill("SA0000000000000000000000");
    await page.getByLabel("Account holder", { exact: true }).fill("SYNTHETIC TEST HOLDER");
  }
  const confirm = page.getByRole("checkbox", { name: /I have reviewed/ });
  await confirm.click(); await page.getByText(/Upload at least one required photo/).waitFor();
  if (cod) { await page.getByText("The IBAN is invalid.", { exact: true }).waitFor(); await page.getByLabel("Saudi IBAN", { exact: true }).fill("SA1000000000000000000000"); }
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9XkAAAAASUVORK5CYII=", "base64");
  let failed = false;
  await page.route("**/api/orders/RF-10517/return-evidence", route => { if (!failed && route.request().method() === "POST") { failed = true; return route.abort(); } return route.continue(); });
  await page.locator("#evidence-102").setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
  await page.getByText("Upload failed. Retry this file.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await page.getByText("Uploaded", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Preview photo" }).click();
  await page.getByRole("img", { name: "Preview photo" }).waitFor();
  await page.getByRole("button", { name: "Close preview" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByText("Uploaded", { exact: true }).waitFor({ state: "hidden" });
  await page.locator("#evidence-102").setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
  await page.getByText("Uploaded", { exact: true }).waitFor();
  await confirm.check();
  await page.getByRole("textbox", { name: /Notes/ }).first().fill("Synthetic note");
  assert.equal(await confirm.isChecked(), false);
  await confirm.focus(); await page.keyboard.press("Space"); assert.equal(await confirm.isChecked(), true);
  // The COD form contains protected synthetic banking; never capture it populated.
  if (!cod) await page.screenshot({ path: join(artifacts, "online-request-desktop.png"), fullPage: true });
  let lostResponse = false;
  if (!cod) await page.route("**/account/orders/RF-10517/returns/new", async route => {
    if (!lostResponse && route.request().method() === "POST" && route.request().postData()?.includes("bank_details")) {
      lostResponse = true; await route.fetch(); await route.abort();
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Send return request", exact: true }).click();
  if (!cod) {
    await page.getByText(/The outcome is not yet confirmed/).waitFor();
    assert.equal(await page.getByRole("checkbox", { name: "Select Synthetic X", exact: true }).isDisabled(), true);
    const retry = page.getByRole("button", { name: "Check and retry the same request", exact: true });
    await retry.evaluate(button => { button.form.requestSubmit(); button.form.requestSubmit(); });
  }
  await page.getByRole("heading", { name: "Return request submitted" }).waitFor();
  await page.getByText("RF-10517-R1", { exact: true }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Return request submitted" }).waitFor();
  await page.screenshot({ path: join(artifacts, `${cod ? "cod" : "online"}-submitted.png`), fullPage: true });
  const list = await (await fetch(`${base}/orders/RF-10517/returns`, { headers: { Authorization: "Bearer rafal-local-customer-901", "X-Country-Code": "SA" } })).json();
  assert.equal(list.data.length, 1);
  await page.goto(`${site}/sa-en/account/orders/RF-10517`); await page.getByText("A return is already in progress for this order.", { exact: true }).waitFor();
  console.log(`PASS customer ${cod ? "COD" : "online"}: partial estimate, reason restriction, required evidence, upload failure/retry, protected preview, confirmation invalidation, keyboard, submission and refresh without duplication.`);
  }
  mock.send({ type: "provision-return-guest" }); [guestFixture] = await once(mock, "message");
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await guest.addCookies([{ name: "rafal_return_fixture", value: guestFixture.credential, url: site, httpOnly: true, sameSite: "Strict" }]);
  await guest.addCookies([{ name: "rafal_guest_city_id_SA", value: "1", url: site }]);
  const lookup = await guest.request.post(`${site}/api/orders/lookup`, { headers: { Origin: site, "Accept-Language": "ar-SA" }, data: { orderNumber: guestFixture.order_number, method: "email", identity: "guest-return@example.invalid" } });
  assert.equal(lookup.status(), 200); assert.equal((await lookup.json()).returnEligible, true);
  const mobile = await guest.newPage(); mobile.setDefaultTimeout(20000);
  mobile.setDefaultNavigationTimeout(120000);
  await mobile.goto(`${site}/sa-ar/orders/${guestFixture.order_number}/returns/new`, { waitUntil: "networkidle" });
  await mobile.getByRole("heading", { name: `طلب إرجاع — ${guestFixture.order_number}` }).waitFor();
  assert.equal(await mobile.locator("html").getAttribute("dir"), "rtl");
  const competing = await guest.newPage(); competing.setDefaultNavigationTimeout(120000); competing.setDefaultTimeout(20000);
  await competing.goto(`${site}/sa-ar/orders/${guestFixture.order_number}/returns/new`, { waitUntil: "networkidle" });
  await mobile.bringToFront();
  await mobile.getByRole("checkbox", { name: "اختيار Synthetic X", exact: true }).check();
  await mobile.getByLabel("سبب الإرجاع", { exact: true }).selectOption("no_longer_needed");
  await mobile.bringToFront();
  await mobile.getByRole("checkbox", { name: /راجعت المنتجات/ }).check();
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.screenshot({ path: join(artifacts, `${cod ? "cod-run" : "online-run"}-guest-mobile-rtl.png`), fullPage: true });
  await competing.bringToFront();
  await competing.getByRole("checkbox", { name: "اختيار Synthetic X", exact: true }).check();
  await competing.getByLabel("سبب الإرجاع", { exact: true }).selectOption("no_longer_needed");
  await competing.getByRole("textbox", { name: /ملاحظات/ }).fill("Synthetic preserved note");
  await competing.bringToFront();
  await competing.getByRole("checkbox", { name: /راجعت المنتجات/ }).check();
  await mobile.bringToFront();
  await mobile.getByRole("checkbox", { name: /راجعت المنتجات/ }).check();
  await mobile.getByRole("button", { name: "إرسال طلب الإرجاع", exact: true }).click();
  await mobile.getByRole("heading", { name: "تم إرسال طلب الإرجاع" }).waitFor({ timeout: 120000 });
  await competing.bringToFront();
  await competing.getByRole("checkbox", { name: /راجعت المنتجات/ }).check();
  await competing.getByRole("button", { name: "إرسال طلب الإرجاع", exact: true }).click();
  await competing.getByRole("alert").filter({ hasText: "تغيّرت أهلية الطلب أو الكميات المتاحة." }).first().waitFor();
  await competing.getByText("إرجاع قيد المعالجة لهذا الطلب.", { exact: true }).waitFor();
  assert.equal(await competing.getByRole("checkbox", { name: /راجعت المنتجات/ }).isChecked(), false);
  assert.equal(await competing.getByRole("textbox", { name: /ملاحظات/ }).inputValue(), "Synthetic preserved note");
  await mobile.goto(`${site}/sa-ar/orders/RF-10517/returns/new`);
  assert.equal(await mobile.getByRole("heading", { name: "طلب إرجاع — RF-10517" }).count(), 0);
  const anonymous = await browser.newContext(), denied = await anonymous.newPage();
  denied.setDefaultNavigationTimeout(120000);
  await denied.goto(`${site}/sa-en/orders/RF-10517/returns/new`);
  assert.equal(await denied.getByRole("heading", { name: "Return request — RF-10517" }).count(), 0);
  console.log("PASS protected guest: scoped proof, mobile RTL, successful submission, two-tab conflict with preserved notes and fresh confirmation, foreign-order and anonymous denial.");
} finally {
  if (guestFixture && mock.connected) mock.send({ type: "revoke-return-guest", credential: guestFixture.credential });
  await browser?.close(); next?.kill(); mock.kill();
}
