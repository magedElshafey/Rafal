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

test("visual fixtures exercise Home sections and Saudi cart reads without enabling mutations", async (t) => {
  const request = await startMock(t, "live");
  for (const code of ["SA", "AE"]) {
    const headers = { "X-Country-Code": code, "X-Locale": "en" };
    const { data } = await (await request("/home", { headers })).json();
    assert.equal(data.categories.length, 4);
    assert.equal(data.why_rafal.length, 3);
    assert.equal(data.testimonials.length, 3);
    assert.ok(data.testimonials.every(({ name }) => name.startsWith("Demo customer")));
    assert.ok(data.banners.some(({ image_url_en }) => image_url_en === null));
    assert.ok(data.banners.some(({ image_url_en }) => image_url_en));
    assert.equal(data.banners.some(({ position }) => position === "loyalty"), code === "SA");
    assert.ok(data.featured.every(({ country_code }) => country_code === code));
    for (const category of data.categories) assert.equal((await request(`/categories/${category.slug}`, { headers })).status, 200);
  }
  for (const language of ["ar", "en"]) {
    const response = await request("/cart?city_id=1", { headers: { "X-Locale": language } });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.items_count, 0);
    assert.equal(data.totals.currency, "SAR");
    assert.equal(data.city.id, 1);
    assert.equal(data.token, undefined);
  }
  assert.equal((await request("/cart", { headers: { "X-Country-Code": "AE" } })).status, 403);
  assert.equal((await request("/cart/items", { method: "POST" })).status, 405);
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

test("dashboard market writes update shopper projections without leaking into Saudi pricing", async (t) => {
  const request = await startMock(t, "live");
  const headers = { Authorization: "Bearer rafal-local-staff-2", "X-Country-Code": "AE", "Content-Type": "application/json" };
  const read = async (path, options) => {
    const response = await request(path, options);
    assert.equal(response.status, 200, path);
    return (await response.json()).data;
  };
  const write = (path, body, method = "PUT") => read(path, { headers, method, body: JSON.stringify(body) });
  const ae = { headers: { "X-Country-Code": "AE", "X-Locale": "en" } };
  const sa = { headers: { "X-Country-Code": "SA" } };
  const pdp = "/products/silver-name-necklace";
  assert.deepEqual((await read("/dashboard/auth/profile", { headers })).permissions, ["countries.manage"]);
  assert.deepEqual((await read("/dashboard/auth/profile", { headers: { Authorization: "Bearer rafal-local-staff-1" } })).permissions, []);
  assert.equal((await request("/dashboard/countries/AE/pause", { method: "POST", headers: { ...headers, Authorization: "Bearer rafal-local-staff-1" }, body: JSON.stringify({ reason: "Planned store maintenance" }) })).status, 403);
  await write("/dashboard/countries/AE/pause", { reason: "Planned store maintenance" }, "POST");
  assert.deepEqual((await read("/countries")).map(({ code }) => code), ["SA"]);
  assert.equal((await request(pdp, ae)).status, 404);
  await write("/dashboard/countries/AE/resume", {}, "POST");
  assert.deepEqual((await read("/countries")).map(({ code }) => code), ["SA", "AE"]);
  await write("/dashboard/products/101/country-sale-price", { sale_price: "145.00", sale_expires_at: null });
  assert.equal((await read(pdp, ae)).variants[0].discounted_price_incl_vat, "145.00");
  assert.equal((await read(pdp, sa)).variants[0].discounted_price_incl_vat, null);
  assert.equal((await read(pdp, sa)).variants[0].effective_price_incl_vat, "161.00");
  await write("/dashboard/products/101/variants/1011/country-sale-price", { sale_price: "140.00", sale_expires_at: null });
  assert.deepEqual((await read(pdp, ae)).variants.map((row) => row.discounted_price_incl_vat), ["145.00", "140.00"]);
  assert.equal((await request("/dashboard/products/101/country-sale-price", { method: "PUT", headers, body: JSON.stringify({ sale_price: "200.00", sale_expires_at: null }) })).status, 422);
  const prices = await read("/dashboard/products/101/country-prices", { headers });
  assert.equal(prices.find((row) => row.country.code === "AE" && row.variant_id === 1011).sale_price, "140.00");
  const missing = await read("/dashboard/products?missing_price=1", { headers });
  assert.deepEqual(missing.map(({ id }) => id), [103]);
  await write("/dashboard/products/101/country-availability", { mode: "specific", country_codes: ["SA"] });
  assert.equal((await (await request(pdp, ae)).json()).code, "product-unavailable-in-country");
  for (const path of ["/products", "/products/saudi-edition/related"]) {
    assert.ok(!(await read(path, ae)).some(({ id }) => id === 101));
  }
  assert.ok(!(await read("/home", ae)).featured.some(({ id }) => id === 101));
  assert.equal((await read(pdp, sa)).id, 101);
  await write("/dashboard/products/101/country-availability", { mode: "all" });
  assert.equal((await read(pdp, ae)).id, 101);
  await write("/dashboard/products/101/country-sale-price", { sale_price: null, sale_expires_at: null });
  assert.ok((await read(pdp, ae)).variants.every((row) => row.discounted_price_incl_vat === null));
  const qa = await write("/dashboard/countries", { code: "QA" }, "POST");
  assert.equal(qa.status, "draft");
  assert.equal(qa.currency, "QAR");
  assert.equal((await read("/dashboard/countries/QA/launch-checklist", { headers })).eligible_to_launch, false);
  assert.ok(!(await read("/countries")).some(({ code }) => code === "QA"));
  assert.equal((await read("/dashboard/products/101/country-prices", { headers })).find((row) => row.country.code === "QA").state, "missing_price");
});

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
