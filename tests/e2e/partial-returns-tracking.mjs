import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const site = "http://localhost:3109", artifacts = join(tmpdir(), "rafal-phase07-browser");
const evidenceOnly = process.argv.includes("--evidence");
const mock = spawn(process.execPath, ["scripts/storefront-mock.mjs"], { stdio: ["ignore", "pipe", "inherit", "ipc"], env: { ...process.env, NODE_ENV: "development", RAFAL_MOCK_PORT: "0", RAFAL_MOCK_ORIGINS: site, RAFAL_RETURN_TENDER: evidenceOnly ? "cod" : "online", RAFAL_RETURN_PAYMENT_OUTCOME: "failed" } });
let next, browser;
const output = (child, regex) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error("Startup timeout")), 120000); child.stdout.on("data", chunk => { const match = String(chunk).match(regex); if (match) { clearTimeout(timer); resolve(match[0]); } }); child.on("error", reject); });
try {
  const base = await output(mock, /http:\/\/127\.0\.0\.1:\d+/);
  async function api(path, body, actor = "customer-901", headers = {}) {
    const response = await fetch(base + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer rafal-local-${actor}`, "X-Country-Code": "SA", "Idempotency-Key": randomUUID(), ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...headers }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    const result = await response.json(); assert.ok(response.ok || (path.endsWith("/refund") && response.status === 502 && result.code === "REFUND_FAILED"), `${path}: ${response.status} ${result.code}`); return result.data;
  }
  const versions = r => ({ expected_order_version: r.order_version, expected_return_version: r.version });
  const detail = id => api(`/orders/RF-10517/returns/${id}`);
  async function create(quantity = 2, order = "RF-10517", headers = {}) {
    const c = await api(`/orders/${order}/return-context`, undefined, "customer-901", headers), lines = [{ order_line_id: 101, quantity, reason_code: "no_longer_needed" }];
    const q = await api(`/orders/${order}/returns/quote`, { expected_order_version: c.order_version, lines }, "customer-901", headers);
    return api(`/orders/${order}/returns`, { expected_order_version: c.order_version, quote_token: q.quote_token, lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })), bank_details: null }, "customer-901", headers);
  }
  async function review(id, count) { const r = await detail(id); return api(`/dashboard/return-requests/${id}/review`, { ...versions(r), lines: [{ order_line_id: 101, approved_quantity: count, rejection_reason: count < r.lines[0].requested_quantity ? "Synthetic partial rejection" : null, rafal_fault: false }], instructions: "Synthetic approved return instructions" }, "staff-5"); }
  async function receive(id, count) { return api(`/dashboard/return-requests/${id}/receipt`, { ...versions(await detail(id)), lines: [{ order_line_id: 101, sellable_quantity: count, damaged_quantity: 0, nonmatching_quantity: 0, evidence: [] }], note: null }, "staff-6"); }
  async function refund(id) { const r = await detail(id), lines = [{ order_line_id: 101, exclusions: [] }], q = await api(`/dashboard/return-requests/${id}/quote`, { ...versions(r), stage: "final", lines }, "staff-7"); return api(`/dashboard/return-requests/${id}/refund`, { ...versions(r), lines, quote_token: q.quote_token, transfer_record: null }, "staff-7"); }
  next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "localhost", "--port", "3109"], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, NODE_ENV: "development", PATH: dirname(process.execPath) + ";" + process.env.PATH, SITE_URL: site, API_BASE_URL: base, NEXT_PUBLIC_API_BASE_URL: base, RAFAL_MULTI_COUNTRY: "1", RAFAL_MULTI_COUNTRY_MOCK: "1", RAFAL_RETURN_GUEST_FIXTURE: "1", RAFAL_MAP_E2E: "1", USE_MOCK_API: "false", USE_MOCK_AUTH: "false", NEXT_TELEMETRY_DISABLED: "1" } });
  await output(next, /Ready/); browser = await chromium.launch({ headless: true }); await mkdir(artifacts, { recursive: true });
  const customer = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await customer.addCookies([{ name: "rafal_auth_access_token", value: "rafal-local-customer-901", url: site, httpOnly: true }, { name: "rafal_guest_city_id_SA", value: "1", url: site }]);
  const page = await customer.newPage(); page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(120000);
  const goto = path => page.goto(site + path, { waitUntil: "networkidle" });
  if (evidenceOnly) {
    await customer.request.get(`${site}/api/orders/RF-10517/return-evidence/999`, { headers: { "Accept-Language": "en-SA" }, timeout: 120000 });
    await goto("/sa-en/account/orders/RF-10517/returns/new");
    await page.getByRole("checkbox", { name: "Select Synthetic X", exact: true }).check();
    await page.getByLabel("Return reason", { exact: true }).selectOption("damaged");
    const input = page.locator("#evidence-101"), png = Buffer.from([137,80,78,71,13,10,26,10,0]);
    const file = { name: "synthetic.png", mimeType: "image/png", buffer: png };
    await input.setInputFiles(Array(5).fill(file)); await page.getByRole("alert").filter({ hasText: "5 MB" }).first().waitFor();
    await input.setInputFiles({ ...file, buffer: Buffer.alloc(5000001) }); await page.getByRole("alert").filter({ hasText: "5 MB" }).first().waitFor();
    const heic = Buffer.concat([Buffer.from([0,0,0,24]), Buffer.from("ftypheic"), Buffer.alloc(12)]);
    await input.setInputFiles({ name: "synthetic.heic", mimeType: "image/heic", buffer: heic }); await page.getByText(/HEIC.*download/i).waitFor();
    const download = page.waitForEvent("download"); await page.getByRole("button", { name: "Download photo" }).click(); await download;
    let failDelete = true;
    await page.route("**/return-evidence/*", route => { if (route.request().method() === "DELETE" && failDelete) { failDelete = false; return route.fulfill({ status: 503, body: "{}" }); } return route.continue(); });
    await page.getByRole("button", { name: "Remove", exact: true }).click(); await page.getByText("Could not remove the attachment. Try again.", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Remove", exact: true }).click(); await page.getByRole("button", { name: "Remove", exact: true }).waitFor({ state: "hidden" });
    await page.getByLabel("Saudi IBAN", { exact: true }).fill("SA1000000000000000000000"); await page.getByLabel("Account holder", { exact: true }).fill("SYNTHETIC TEST HOLDER");
    await input.setInputFiles(file); await page.getByText("Uploaded", { exact: true }).waitFor();
    await page.route("**/return-evidence/*", route => route.request().method() === "DELETE" ? route.fulfill({ status: 403, body: "{}" }) : route.continue());
    await page.getByRole("button", { name: "Remove", exact: true }).click(); await page.getByText(/session has ended/i).first().waitFor();
    assert.equal(await page.getByLabel("Saudi IBAN", { exact: true }).inputValue(), ""); assert.equal(await page.getByRole("button", { name: "Send return request", exact: true }).isDisabled(), true);
    await page.unroute("**/return-evidence/*"); await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("checkbox", { name: "Select Synthetic X", exact: true }).check(); await page.getByLabel("Return reason", { exact: true }).selectOption("damaged");
    await page.getByLabel("Saudi IBAN", { exact: true }).fill("SA1000000000000000000000"); await page.getByLabel("Account holder", { exact: true }).fill("SYNTHETIC TEST HOLDER");
    await customer.clearCookies({ name: "rafal_auth_access_token" });
    await input.setInputFiles(file); await page.getByText(/session has ended/i).first().waitFor();
    assert.equal(await page.getByLabel("Saudi IBAN", { exact: true }).inputValue(), ""); assert.equal(await page.getByRole("button", { name: "Send return request", exact: true }).isDisabled(), true);
    await page.screenshot({ path: join(artifacts, "evidence-session-expiry.png"), fullPage: true });
    console.log("PASS Phase 03 follow-up: HEIC download, fifth/oversized rejection, deletion failure/retry and upload authorization loss clears banking and blocks submission.");
  } else {
    const first = await create(); await review(first.return_id, 2); await receive(first.return_id, 2); await refund(first.return_id);
    await goto(`/sa-en/account/orders/RF-10517?return_id=${first.return_id}#return-${first.return_id}`);
    await page.getByText("Your refund is being processed.", { exact: true }).waitFor(); assert.equal((await page.locator("#returns").innerText()).includes("gateway"), false);
    await refund(first.return_id); await page.reload({ waitUntil: "networkidle" });
    await page.getByText("Partially returned", { exact: true }).waitFor(); await page.getByText("Refunded 2 of 5", { exact: true }).waitFor();
    await page.locator(`#return-${first.return_id}`).getByText(/Refunded.*162/).first().waitFor();
    await page.screenshot({ path: join(artifacts, "partial-return-desktop.png"), fullPage: true });
    await goto("/sa-en/account/orders"); await page.getByText("Partially returned", { exact: true }).waitFor();
    const pending = await create(1); await goto(`/sa-en/account/orders/RF-10517?return_id=${pending.return_id}`);
    await page.getByRole("button", { name: "Cancel return request", exact: true }).click(); await page.getByRole("dialog").waitFor();
    let dropped = false;
    await page.route("**/account/orders/RF-10517?**", async route => { if (!dropped && route.request().method() === "POST" && route.request().postData()?.includes("expected_return_version")) { dropped = true; await route.fetch(); await route.abort(); } else await route.continue(); });
    await page.getByRole("button", { name: "Yes, cancel", exact: true }).click(); await page.getByRole("button", { name: "Check and retry cancellation", exact: true }).waitFor();
    await page.getByRole("button", { name: "Check and retry cancellation", exact: true }).evaluate(button => { button.click(); button.click(); });
    await page.getByRole("dialog").waitFor({ state: "hidden" }); assert.equal((await detail(pending.return_id)).status, "cancelled");
    await page.getByRole("link", { name: "Request another return", exact: true }).waitFor();
    const race = await create(2); await page.reload({ waitUntil: "networkidle" }); await page.getByRole("button", { name: "Cancel return request", exact: true }).click();
    await review(race.return_id, 1); await page.getByRole("button", { name: "Yes, cancel", exact: true }).click(); await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByText("Partially approved", { exact: true }).waitFor(); await page.getByText("Synthetic partial rejection", { exact: true }).waitFor(); await page.getByText("Synthetic approved return instructions", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Cancel return request", exact: true }).count(), 0);
    await page.setViewportSize({ width: 390, height: 844 }); await goto(`/sa-ar/account/orders/RF-10517?return_id=${race.return_id}#return-${race.return_id}`);
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl"); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: join(artifacts, "partial-approval-mobile-rtl.png"), fullPage: true });
    await receive(race.return_id, 1); await refund(race.return_id); await refund(race.return_id);
    for (let i = 0; i < 4; i++) { const r = await create(1); await api(`/orders/RF-10517/returns/${r.return_id}/cancel`, versions(await detail(r.return_id))); }
    await goto(`/sa-en/account/orders/RF-10517?return_id=${first.return_id}#return-${first.return_id}`); await page.locator(`#return-${first.return_id}`).waitFor();
    await page.getByRole("button", { name: "Next", exact: true }).click(); await page.getByText("Page 2 of 2", { exact: true }).waitFor();
    await goto("/sa-en/account/orders/RF-10520"); await page.getByText("Historical return. Item quantities and refund details are unavailable.", { exact: true }).waitFor();
    mock.send({ type: "provision-return-guest" }); const [fixture] = await once(mock, "message");
    const guest = await browser.newContext({ viewport: { width: 390, height: 844 } }); await guest.addCookies([{ name: "rafal_return_fixture", value: fixture.credential, url: site, httpOnly: true, sameSite: "Strict" }, { name: "rafal_guest_city_id_SA", value: "1", url: site }]);
    await guest.request.post(site + "/api/orders/lookup", { headers: { Origin: site, "Accept-Language": "en-SA" }, data: { orderNumber: fixture.order_number, method: "email", identity: "guest-return@example.invalid" } });
    const headers = { Authorization: "", "X-Rafal-Return-Fixture-Session": fixture.credential }, g = await create(1, fixture.order_number, headers);
    const mobile = await guest.newPage(); mobile.setDefaultTimeout(30000); mobile.setDefaultNavigationTimeout(120000);
    await mobile.goto(`${site}/sa-en/track-order?order=${fixture.order_number}&return_id=${g.return_id}`, { waitUntil: "networkidle" });
    await mobile.locator("#guest-order-email").fill("guest-return@example.invalid"); await mobile.getByRole("button", { name: /Track order/i }).click();
    await mobile.locator(`#return-${g.return_id}`).waitFor(); await mobile.getByRole("button", { name: "Cancel return request", exact: true }).click(); await mobile.getByRole("button", { name: "Yes, cancel", exact: true }).click(); await mobile.getByRole("dialog").waitFor({ state: "hidden" });
    await mobile.getByText("Cancelled", { exact: true }).waitFor(); await mobile.getByRole("link", { name: "Request another return", exact: true }).waitFor();
    await mobile.screenshot({ path: join(artifacts, "guest-cancelled-mobile.png"), fullPage: true });
    mock.send({ type: "revoke-return-guest", credential: fixture.credential }); await mobile.getByRole("button", { name: "Refresh returns", exact: true }).click(); await mobile.getByText(/Return access has expired/).waitFor(); assert.equal(await mobile.locator(`#return-${g.return_id}`).count(), 0);
    console.log("PASS Phase 07: live HTTP lifecycle, failed refund concealment, O1 totals/labels, cancellation replay/double click, review race, pagination/deep link, legacy, mobile RTL, protected guest cancellation/revocation.");
  }
  console.log(`Screenshots: ${artifacts}`);
} finally { await browser?.close(); next?.kill(); mock.kill(); }
