import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";

test("production cannot launch the standalone mock", async () => {
  const child = spawn(process.execPath, ["scripts/storefront-mock.mjs"], {
    env: { ...process.env, NODE_ENV: "production" }, stdio: "ignore",
  });
  const [code] = await once(child, "exit");
  assert.equal(code, 1);
});

async function startMock(t, status) {
  const child = spawn(process.execPath, ["scripts/storefront-mock.mjs"], {
    env: { ...process.env, NODE_ENV: "development", RAFAL_MOCK_PORT: "0", RAFAL_MOCK_UAE_STATUS: status },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(async () => {
    if (child.exitCode !== null) return;
    const finished = once(child, "exit");
    child.kill();
    await finished;
  });
  const [stdout] = await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(([code]) => { throw new Error(`Mock exited before listening (${code})`); }),
  ]);
  const base = /http:\/\/127\.0\.0\.1:\d+/.exec(String(stdout))?.[0];
  assert.ok(base);
  return (path, options) => fetch(base + path, options);
}

test("draft UAE is excluded from shopper discovery and remains unavailable by direct lookup", async (t) => {
  const request = await startMock(t, "draft");
  const { data } = await (await request("/countries")).json();
  assert.deepEqual(data.map(({ code }) => code), ["SA"]);
  const response = await request("/countries/AE/cities");
  assert.equal(response.status, 404);
  assert.equal((await response.json()).code, "store-unavailable");
});

test("paused shopper directory and dashboard assignments, orders and staff writes", async (t) => {
  const request = await startMock(t, "paused");
  const data = async (path, options) => {
    const response = await request(path, options);
    const body = await response.json();
    assert.equal(response.ok, true, JSON.stringify(body));
    return body.data;
  };
  const login = (name, password = "rafal-local-only") => {
    const body = new FormData();
    body.set("email", `${name}@example.invalid`);
    body.set("password", password);
    return { method: "POST", body };
  };
  const loginPath = "/dashboard/auth/login";
  assert.equal((await request(loginPath, login("regional", "incorrect"))).status, 401);
  const loginOptions = async (name, country) => {
    const { token } = await data(loginPath, login(name));
    return { headers: { Authorization: `Bearer ${token}`, "Default-Language": "en", ...(country && { "X-Country-Code": country }) } };
  };
  const regional = await loginOptions("regional", "AE");
  const sa = await loginOptions("sa-only", "AE");
  const noAccess = await loginOptions("no-access", "SA");
  assert.deepEqual((await data("/countries")).map(({ code }) => code), ["SA"]);
  assert.equal((await (await request("/countries/AE/cities")).json()).code, "store-paused");
  assert.deepEqual((await data("/dashboard/auth/profile", sa)).assigned_countries.map(({ code }) => code), ["SA"]);
  assert.deepEqual((await data("/dashboard/auth/profile", noAccess)).assigned_countries, []);
  assert.equal((await request("/dashboard/orders", sa)).status, 403);
  const all = await data("/dashboard/countries", regional);
  assert.equal(all.find(({ code }) => code === "AE")?.status, "paused");
  const [order] = await data("/dashboard/orders", regional);
  assert.equal(order.currency, "AED");
  assert.equal((await data(`/dashboard/orders/${order.id}`, regional)).money.currency, "AED");
  assert.equal((await data("/dashboard/orders/statuses", regional))[1].label, "Confirmed");
  assert.equal((await data("/dashboard/warehouses", regional))[0].id, order.warehouse.id);
  await data(`/dashboard/orders/${order.id}/status`, {
    method: "PATCH", headers: { ...regional.headers, "Content-Type": "application/json" },
    body: JSON.stringify({ status: "confirmed" }),
  });
  assert.equal((await data(`/dashboard/orders/${order.id}`, regional)).status, "confirmed");
  const form = new FormData();
  form.set("name", "Test Staff");
  form.set("email", "new@example.invalid");
  form.set("roles[]", "Super Admin");
  form.set("country_access[mode]", "specific");
  form.append("country_access[country_codes][]", "AE");
  const record = await data("/dashboard/admins", { ...regional, method: "POST", body: form });
  assert.deepEqual(record.country_access, { mode: "specific", country_codes: ["AE"] });
  form.set("country_access[mode]", "all");
  await data(`/dashboard/admins/${record.id}`, { ...regional, method: "PUT", body: form });
  assert.deepEqual((await data(`/dashboard/admins/${record.id}`, regional)).country_access, { mode: "all" });
  const cors = await request("/dashboard/orders", { method: "OPTIONS", headers: { Origin: "http://localhost:5173" } });
  assert.equal(cors.status, 204);
  assert.match(cors.headers.get("access-control-allow-headers"), /Authorization/);
  assert.equal((await request("/countries", { headers: { Origin: "https://example.invalid" } })).status, 403);
});
