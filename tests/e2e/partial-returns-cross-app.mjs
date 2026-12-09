// Run from Storefront with the existing installed Node and Playwright.
// Optional RAFAL_DASHBOARD_ROOT, RAFAL_QA_ARTIFACTS and PLAYWRIGHT_EXECUTABLE_PATH.
// Principal lifecycle mutations are UI-only; HTTP below is read-only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { dirname, resolve, join, delimiter } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dashboard = resolve(process.env.RAFAL_DASHBOARD_ROOT || join(root, "../rafal-dashboard"));
const mode = process.argv[2] || "sequential";
assert.ok(["sequential", "failed", "unknown", "processing", "cod", "lost", "replay", "race", "necklace", "fees"].includes(mode));
const fullFault = ["necklace", "fees"].includes(mode), cod = ["cod", "fees"].includes(mode);
const artifacts = join(process.env.RAFAL_QA_ARTIFACTS || join(tmpdir(), "rafal-phase08"), mode);
const children = [];
let browser, active, secretLogged = false;
async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function launch(args, cwd, env, pattern) {
  const child = spawn(process.execPath, args, { cwd, windowsHide: true,
    env: { ...process.env, PATH: dirname(process.execPath) + delimiter + process.env.PATH, ...env },
    stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  child.stderr.on("data", () => {}); // Never export raw application diagnostics/credentials.
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("Owned application startup timeout")), 120000);
    child.stdout.on("data", chunk => {
      output = (output + chunk).slice(-8192);
      const match = pattern.exec(output);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", code => { clearTimeout(timer); reject(new Error(`Owned application exited ${code}`)); });
  });
}
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNa0AAAAASUVORK5CYII=", "base64");
const evidence = { name: "synthetic.png", mimeType: "image/png", buffer: png };
async function language(page, value = "en") {
  await page.evaluate(async value => { const { default: i18n } = await import("/src/config/i18.ts"); await i18n.changeLanguage(value); }, value);
}
async function screenshot(page, name) {
  await page.bringToFront();
  assert.equal(await page.locator("[data-private-bank]").count(), 0);
  // Do not capture COD customer bank fields or attachment previews.
  await page.screenshot({ path: join(artifacts, name + ".png"), fullPage: true });
}
try {
  await mkdir(artifacts, { recursive: true });
  const storePort = await freePort(), dashPort = await freePort();
  const site = `http://localhost:${storePort}`, web = `http://127.0.0.1:${dashPort}`;
  const base = await launch(["scripts/storefront-mock.mjs"], root, {
    NODE_ENV: "development", RAFAL_MOCK_PORT: "0", RAFAL_MOCK_ORIGINS: `${site},${web}`,
    RAFAL_RETURN_TENDER: cod ? "cod" : "online",
    RAFAL_RETURN_QA_FIXTURE: fullFault ? mode : "",
    RAFAL_RETURN_PAYMENT_OUTCOME: ["failed", "unknown", "processing"].includes(mode) ? mode : "succeeded",
  }, /Storefront mock listening on (http:\/\/127\.0\.0\.1:\d+)/);
  await launch(["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "localhost", "--port", String(storePort)], root, {
    NODE_ENV: "development", SITE_URL: site, API_BASE_URL: base, NEXT_PUBLIC_API_BASE_URL: base,
    RAFAL_MULTI_COUNTRY: "1", RAFAL_MULTI_COUNTRY_MOCK: "1", RAFAL_MAP_E2E: "1",
    USE_MOCK_API: "false", USE_MOCK_AUTH: "false", NEXT_TELEMETRY_DISABLED: "1",
  }, /(Ready)/);
  await launch(["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(dashPort), "--strictPort"], dashboard,
    { VITE_API_BASE_URL: base, NO_COLOR: "1" }, /Local:\s+(http:\/\/127\.0\.0\.1:\d+)/);
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
  async function newPage(customer = false) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route("**/*", route => ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
    if (customer) await context.addCookies([
      { name: "rafal_auth_access_token", value: "rafal-local-customer-901", url: site, httpOnly: true },
      { name: "rafal_guest_city_id_SA", value: "1", url: site },
    ]);
    const page = await context.newPage();
    page.on("console", message => {
      if (/SA1000000000000000000000|SYNTHETIC TEST HOLDER/.test(message.text())) secretLogged = true;
    });
    page.setDefaultTimeout(45000); page.setDefaultNavigationTimeout(120000);
    return page;
  }
  async function read(path, actor = "customer-901") {
    const response = await fetch(base + path, { headers: { Authorization: `Bearer rafal-local-${actor}`, "X-Country-Code": "SA" } });
    assert.equal(response.status, 200, path);
    return (await response.json()).data;
  }
  async function staff(role) {
    const page = await newPage();
    await page.goto(web + "/login");
    await page.locator("input[name=email]").fill(`returns-${role}@example.invalid`);
    await page.locator("input[name=password]").fill("rafal-local-only");
    await page.locator("button[type=submit]").click(); await page.waitForURL("**/dashboard**");
    return page;
  }
  const customer = await newPage(true);
  const manager = await staff("manager"), warehouse = await staff("warehouse"), finance = await staff("finance");
  const runs = mode === "sequential" ? [
    { x: 2, y: 0, approvedY: 0, amount: "162.00", vat: "21.13" },
    { x: 3, y: 2, approvedY: 1, amount: "378.00", vat: "49.31" },
    { x: 0, y: 1, approvedY: 1, amount: "135.00", vat: "17.61" },
  ] : [{ x: fullFault ? 1 : 2, y: 0, approvedY: 0,
    amount: mode === "necklace" ? "175.00" : mode === "fees" ? "190.00" : "162.00",
    vat: mode === "necklace" ? "22.83" : mode === "fees" ? "24.79" : "21.13" }];
  for (const [index, run] of runs.entries()) {
    const sequence = index + 1;
    console.log(`START ${mode} R${sequence}: customer UI`);
    active = customer;
    await customer.goto(site + "/sa-en/account/orders/RF-10517");
    await customer.goto(site + "/sa-en/account/orders/RF-10517/returns/new", { waitUntil: "networkidle" });
    for (const [name, quantity, reason] of [["X", run.x, "no_longer_needed"], ["Y", run.y, "engraving_error"]]) {
      if (!quantity) continue;
      await customer.getByRole("checkbox", { name: `Select Synthetic ${fullFault ? "necklace" : name}`, exact: true }).check();
      const decrease = customer.getByRole("button", { name: `Decrease quantity for Synthetic ${name}` });
      const available = index === 0 ? 5 : index === 1 ? 3 : 1;
      const initial = fullFault ? 1 : name === "X" ? available : index === 1 ? 2 : 1;
      for (let n = initial; n > quantity; n--) await decrease.click();
      await customer.getByLabel("Return reason", { exact: true }).last().selectOption(fullFault ? "damaged" : reason);
    }
    if (run.y || fullFault) {
      await customer.locator(fullFault ? "#evidence-101" : "#evidence-102").setInputFiles(evidence);
      await customer.getByText("Uploaded", { exact: true }).waitFor();
    }
    if (cod) {
      await customer.getByLabel("Saudi IBAN", { exact: true }).fill("SA1000000000000000000000");
      await customer.getByLabel("Account holder", { exact: true }).fill("SYNTHETIC TEST HOLDER");
    }
    await customer.getByRole("checkbox", { name: /I have reviewed/ }).check();
    if (!cod) await screenshot(customer, `R${sequence}-request`);
    await customer.getByRole("button", { name: "Send return request", exact: true }).click();
    await customer.getByRole("heading", { name: "Return request submitted" }).waitFor();
    const records = await read("/orders/RF-10517/returns");
    const record = records.find(r => r.reference === `RF-10517-R${sequence}`);
    assert.ok(record); const id = record.id;
    assert.equal((await read("/orders/RF-10517/return-context")).eligibility.can_create, false);
    await screenshot(customer, `R${sequence}-submitted`);
    console.log(`R${sequence}: manager UI, reference ${record.reference}`);
    active = manager;
    await manager.goto(web + "/dashboard/return-requests?country=sa");
    await manager.getByRole("link", { name: record.reference, exact: true }).first().click();
    await manager.getByRole("spinbutton").first().waitFor(); await language(manager);
    if (run.y) {
      await manager.getByRole("button", { name: /Evidence #/ }).first().click();
      await manager.getByRole("dialog").locator("img").waitFor();
      await manager.keyboard.press("Escape");
      if (run.y > run.approvedY) {
        await manager.getByRole("spinbutton").last().fill(String(run.approvedY));
        await manager.getByLabel(/rejection reason/i).last().selectOption("photos");
      }
      await manager.getByLabel(/Return instructions/i).fill("Return approved units to the original warehouse. Synthetic QA instructions.");
    }
    await manager.getByRole("button", { name: /Review estimate and decision/i }).click();
    await manager.getByRole("dialog").waitFor();
    await manager.keyboard.press("Escape");
    await manager.waitForFunction(() => document.activeElement?.textContent?.toLowerCase().includes("review estimate and decision"));
    await manager.getByRole("button", { name: /Review estimate and decision/i }).click();
    await manager.getByRole("button", { name: /Save decision/i }).click();
    await manager.getByText(/Review saved/).waitFor();
    await customer.goto(site + `/sa-en/account/orders/RF-10517?return_id=${id}#return-${id}`);
    await customer.locator(`#return-${id}`).getByText(run.y > run.approvedY ? "Partially approved" : "Approved", { exact: true }).waitFor();
    await screenshot(customer, `R${sequence}-decision`);
    console.log(`R${sequence}: warehouse UI`);
    active = warehouse;
    await warehouse.goto(web + "/dashboard/warehouses/1/expected-returns?country=sa&q=RF-10517");
    await warehouse.getByRole("link", { name: record.reference, exact: true }).first().click();
    await warehouse.locator('input[type="number"]').first().waitFor(); await language(warehouse);
    if (run.x) await warehouse.locator('input[name="lines.101.sellable"]').fill(String(run.x));
    if (run.approvedY) {
      await warehouse.locator('input[name="lines.102.damaged"]').fill(String(run.approvedY));
      await warehouse.getByLabel(/Damaged notes/i).last().fill("Synthetic engraving defect");
      await warehouse.getByLabel(/Damaged photos/i).last().setInputFiles(evidence);
      await warehouse.getByText("Uploaded", { exact: true }).waitFor();
    }
    await warehouse.getByRole("button", { name: /Review receipt/i }).click();
    await warehouse.getByRole("dialog").waitFor(); await screenshot(warehouse, `R${sequence}-receipt`);
    await warehouse.getByRole("button", { name: /Confirm receipt/i }).click();
    await warehouse.getByText(/Receipt recorded/).waitFor();
    console.log(`R${sequence}: finance UI`);
    active = finance;
    await finance.goto(web + `/dashboard/return-requests/${id}?country=sa`);
    await finance.getByRole("heading", { level: 1 }).waitFor(); await language(finance);
    await finance.getByRole("region", { name: /Final refund quote/i }).waitFor();
    if (cod) {
      const expiryPage = await staff("finance");
      await expiryPage.clock.install();
      await expiryPage.goto(web + `/dashboard/return-requests/${id}?country=sa`);
      await expiryPage.getByRole("heading", { level: 1 }).waitFor(); await language(expiryPage);
      await expiryPage.getByRole("button", { name: /Reveal protected bank details/i }).click();
      await expiryPage.locator("[data-private-bank]").waitFor();
      await expiryPage.clock.fastForward(300001);
      await expiryPage.locator("[data-private-bank]").waitFor({ state: "detached" });
      await expiryPage.close();
      await finance.getByRole("button", { name: /Reveal protected bank details/i }).click();
      await finance.locator("[data-private-bank]").waitFor();
      assert.equal(await finance.evaluate(async () => {
        const { queryClient } = await import("/src/lib/react-query/query-client.ts");
        const state = JSON.stringify([queryClient.getQueryCache().getAll().map(q => q.state),
          queryClient.getMutationCache().getAll().map(m => m.state), { ...localStorage }, { ...sessionStorage }]);
        return /SA1000000000000000000000|SYNTHETIC TEST HOLDER/.test(state);
      }), false, "Protected values leaked into a cache or storage");
      await finance.getByRole("dialog").getByRole("button", { name: /Cancel/i }).click();
      await finance.locator("[data-private-bank]").waitFor({ state: "detached" });
      await finance.getByLabel(/Transfer reference/i).fill("SYNTHETIC-PHASE08");
      await finance.getByLabel(/Transfer date/i).fill(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date()));
      await finance.getByRole("checkbox").check();
    }
    const commands = [];
    finance.on("request", request => {
      if (request.url().endsWith("/refund")) commands.push({ key: request.headers()["idempotency-key"], body: request.postData() });
    });
    if (["lost", "replay"].includes(mode)) {
      let dropped = false;
      await finance.route("**/return-requests/*/refund", async route => {
        if (!dropped) { dropped = true; if (mode === "lost") await route.fetch(); await route.abort(); }
        else await route.continue();
      });
    }
    let competing;
    if (mode === "race") {
      competing = await finance.context().newPage(); competing.setDefaultTimeout(45000);
      await competing.goto(web + `/dashboard/return-requests/${id}?country=sa`);
      await competing.getByRole("heading", { level: 1 }).waitFor(); await language(competing);
      await competing.getByRole("button", { name: /Review refund/i }).click();
      await competing.getByRole("dialog").waitFor();
    }
    async function submit() {
      await finance.getByRole("button", { name: /Review refund/i }).click();
      await finance.getByRole("dialog").waitFor(); await screenshot(finance, `R${sequence}-refund`);
      for (let tab = 0; tab < 4; tab++) {
        await finance.keyboard.press("Tab");
        assert.ok(await finance.evaluate(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement)));
      }
      await finance.getByRole("dialog").getByRole("button", { name: /Confirm refund/i }).evaluate(button => { button.click(); button.click(); });
    }
    await submit();
    if (competing) {
      await competing.getByRole("dialog").getByRole("button", { name: /Confirm refund/i }).click();
      await competing.getByRole("dialog").waitFor({ state: "hidden" });
    }
    if (mode === "replay") {
      await finance.getByRole("button", { name: /Replay unchanged command/i }).click();
    }
    if (mode === "failed") {
      await finance.getByText(/Refund failed definitively/i).waitFor();
      await customer.reload(); await customer.getByText("Your refund is being processed.", { exact: true }).waitFor();
      await finance.getByRole("button", { name: /Start a fresh refund draft/i }).click(); await submit();
    }
    if (["unknown", "processing"].includes(mode)) {
      await finance.getByRole("button", { name: /Reconcile existing attempt/i }).waitFor();
      assert.equal(await finance.getByRole("button", { name: /Confirm refund/i }).count(), 0);
      await finance.getByRole("button", { name: /Reconcile existing attempt/i }).click();
    }
    await finance.getByRole("region", { name: /Refund history/i }).getByText(/Refund settled/i).waitFor();
    const canonical = await read(`/dashboard/return-requests/${id}?contract=partial_returns_v1`, "staff-7");
    assert.equal(/SA1000000000000000000000|SYNTHETIC TEST HOLDER/.test(JSON.stringify(canonical)), false);
    assert.equal(canonical.status, "refunded"); assert.equal(canonical.refund.amount, run.amount);
    assert.equal(canonical.refund.vat, run.vat);
    assert.deepEqual(canonical.refund.fees.map(f => [f.code, f.amount]),
      mode === "fees" ? [["shipping", "25.00"], ["gift_wrap", "15.00"]] : mode === "necklace" ? [["shipping", "25.00"]] : []);
    assert.equal(canonical.attempts.filter(a => a.status === "succeeded").length, 1);
    await competing?.close();
    if (mode === "replay") { assert.equal(commands.length, 2); assert.deepEqual(commands[1], commands[0]); }
    if (mode === "failed") { assert.equal(commands.length, 2); assert.notEqual(commands[1].key, commands[0].key); }
    await customer.reload({ waitUntil: "networkidle" });
    await customer.locator(`#return-${id}`).getByText(new RegExp(`Refunded.*${run.amount}`)).first().waitFor();
    await screenshot(customer, `R${sequence}-settled`);
    await finance.goto(web + "/dashboard/orders/10517?country=sa");
    await finance.getByRole("heading", { level: 1 }).waitFor(); await language(finance);
    await finance.getByText(/Previously refunded/i).waitFor();
    await finance.getByText("15%", { exact: true }).waitFor();
    const currentContext = await read("/orders/RF-10517/return-context");
    const staffOrder = await read("/dashboard/orders/10517", "staff-7");
    assert.equal(staffOrder.money.total, currentContext.paid_total);
    assert.equal(staffOrder.return_summary.refunded_total, currentContext.refunded_total);
    await finance.getByText(`Previously refunded: ${currentContext.refunded_total} SAR`, { exact: true }).waitFor();
    await screenshot(finance, `R${sequence}-order`);
    console.log(`PASS R${sequence}: ${record.reference}, ${run.amount} SAR, VAT ${run.vat}, one successful settlement`);
  }
  if (mode === "sequential") {
    await customer.getByText("Fully returned", { exact: true }).waitFor();
    const context = await read("/orders/RF-10517/return-context");
    assert.equal(context.eligibility.can_create, false);
    assert.equal(context.paid_total, "700.00");
    assert.equal(context.refunded_total, "675.00");
    assert.equal((await read("/orders/RF-10517/returns")).length, 3);
  }
  for (const width of [768, 390]) {
    await customer.emulateMedia({ reducedMotion: "reduce" });
    await finance.emulateMedia({ reducedMotion: "reduce" });
    await customer.setViewportSize({ width, height: 900 });
    await customer.goto(site + "/sa-ar/account/orders/RF-10517");
    assert.equal(await customer.locator("html").getAttribute("dir"), "rtl");
    assert.equal(await customer.getByText("refunded", { exact: true }).count(), 0);
    if (mode === "sequential" || fullFault) await customer.getByText("تم الاسترداد", { exact: true }).first().waitFor();
    assert.ok(await customer.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await screenshot(customer, `customer-rtl-${width}`);
    await finance.setViewportSize({ width, height: 900 }); await language(finance, "ar");
    assert.equal(await finance.getByText("refunded", { exact: true }).count(), 0);
    assert.ok(await finance.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await screenshot(finance, `dashboard-rtl-${width}`);
  }
  assert.equal(secretLogged, false, "Protected values reached browser console");
  console.log(`PASS shared cross-application ${mode}; artifacts ${artifacts}`);
} catch (error) {
  // Failure diagnostics deliberately omit DOM, response bodies, traces and screenshots.
  console.error(`FAIL cross-application ${mode}: ${error.message}`);
  if (active) console.error(`Actor page path: ${new URL(active.url()).pathname}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  for (const child of children.reverse()) if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, "exit"); child.kill(); await exited;
  }
}
