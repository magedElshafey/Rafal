// Explicit isolated local launcher; credentials travel by IPC and HttpOnly cookie only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "@playwright/test";

const production = process.argv.includes("--production");
const site = production ? "http://127.0.0.1:3105" : "http://127.0.0.1:3104";
const mock = spawn(process.execPath, ["scripts/storefront-mock.mjs"], { stdio: ["ignore", "pipe", "pipe", "ipc"], env: { ...process.env, NODE_ENV: "development", RAFAL_MOCK_PORT: "0", RAFAL_MOCK_ORIGINS: site } });
let next, browser, context, fixture;
try {
  const base = await new Promise((resolve, reject) => {
    mock.stdout.on("data", chunk => { const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/); if (match) resolve(match[0]); });
    mock.on("error", reject); mock.on("exit", code => reject(new Error(`Mock exited ${code}`)));
  });
  mock.send({ type: "provision-return-guest" }); [fixture] = await once(mock, "message");
  next = spawn(process.execPath, ["node_modules/next/dist/bin/next", production ? "start" : "dev", "--hostname", "127.0.0.1", "--port", new URL(site).port], {
    stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: production ? "production" : "development", SITE_URL: site, API_BASE_URL: base, NEXT_PUBLIC_API_BASE_URL: base,
      RAFAL_MULTI_COUNTRY: "1", RAFAL_MULTI_COUNTRY_MOCK: production ? "0" : "1", RAFAL_RETURN_GUEST_FIXTURE: "1", USE_MOCK_API: "false", USE_MOCK_AUTH: "false", NEXT_PUBLIC_LOCATIONIQ_TOKEN: "", NEXT_TELEMETRY_DISABLED: "1" },
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Next startup timed out")), 60000);
    next.stdout.on("data", chunk => { if (String(chunk).includes("Ready")) { clearTimeout(timeout); resolve(); } });
    next.on("error", reject); next.on("exit", code => reject(new Error(`Next exited ${code}`)));
    next.stderr.on("data", chunk => process.stderr.write(chunk));
  });
  browser = await chromium.launch({ headless: true }); context = await browser.newContext();
  await context.addCookies([{ name: "rafal_return_fixture", value: fixture.credential, url: site, httpOnly: true, secure: false, sameSite: "Strict" }]);
  const lookup = () => context.request.post(`${site}/api/orders/lookup`, { headers: { Origin: site, "Accept-Language": "en-SA" }, data: { orderNumber: fixture.order_number, method: "email", identity: "guest-return@example.invalid" } });
  const response = await lookup();
  if (production) {
    assert.equal(response.status(), 404, await response.text());
    const denied = await fetch(`${base}/orders/${fixture.order_number}/return-context`, { headers: { "X-Rafal-Return-Fixture-Session": fixture.credential, "X-Country-Code": "SA" } });
    assert.equal(denied.status, 401, "production must not exchange fixture proof even with the opt-in flag");
    console.log("PASS: production ignores fixture cookie and does not exchange proof or forward fixture credentials.");
  } else {
  assert.equal(response.status(), 200, await response.text());
  const responseText = await response.text(); assert.ok(!responseText.includes(fixture.credential)); assert.ok(!responseText.includes(fixture.verification_id));
  assert.equal((await lookup()).status(), 200, "repeated lookup replays G1 safely");
  const cookies = await context.cookies(); assert.equal(cookies.find(c => c.name === "rafal_return_fixture").httpOnly, true);
  assert.ok(!cookies.some(c => c.name === "rafal_auth_access_token"));
  const headers = { "X-Rafal-Return-Fixture-Session": fixture.credential, "X-Country-Code": "SA" };
  const granted = await fetch(`${base}/orders/${fixture.order_number}/return-context`, { headers }); assert.equal(granted.status, 200);
  mock.send({ type: "revoke-return-guest", credential: fixture.credential });
  await context.clearCookies();
  // IPC revocation is processed before the subsequent request on the same event loop.
  const revoked = await fetch(`${base}/orders/${fixture.order_number}/return-context`, { headers }); assert.equal(revoked.status, 401);
  console.log("PASS: protected browser fixture lookup → server-held G1 grant; repeat, HttpOnly isolation, no credential disclosure, teardown revocation.");
  }
} finally {
  if (fixture && mock.connected) mock.send({ type: "revoke-return-guest", credential: fixture.credential });
  await context?.close(); await browser?.close(); next?.kill(); mock.kill();
}
