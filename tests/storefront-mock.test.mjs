import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";

for (const [id, role, permission, scope, warehouses] of [
  [5, "manager", "returns.manage", "country", []],
  [6, "warehouse", "returns.receive", "assigned_warehouses", [1]],
  [7, "finance", "orders.refund", "country", []],
  [8, "unassigned warehouse", "returns.receive", "assigned_warehouses", []],
]) test(`P1 standalone ${role} preserves the complete country contract and return access`, async t => {
  const request = await startMock(t, "live");
  const profile = async actor => {
    const response = await request("/dashboard/auth/profile", { headers: { Authorization: `Bearer rafal-local-staff-${actor}` } });
    assert.equal(response.status, 200);
    const envelope = await response.json(); assert.equal(envelope.success, true);
    return envelope.data;
  };
  const baseline = await profile(1), actual = await profile(id);
  assert.deepEqual(actual.assigned_countries, baseline.assigned_countries);
  assert.deepEqual(actual.assigned_countries, [{ code: "SA", name: { ar: "السعودية", en: "Saudi Arabia" }, currency: "SAR",
    currency_decimals: 2, dial_code: "+966", status: "live", is_main: true, vat_rate: 15, languages: ["ar", "en"] }]);
  assert.deepEqual(actual.country_access, { mode: "specific", country_codes: ["SA"] });
  assert.deepEqual(actual.admin.country_access, actual.country_access);
  assert.equal(actual.default_country_code, "SA"); assert.equal(actual.admin.id, id);
  assert.deepEqual(actual.roles, []); assert.deepEqual(actual.admin.roles, []);
  assert.deepEqual(actual.permissions, [permission]);
  assert.deepEqual(actual.return_access, { read_scope: scope, warehouse_ids: warehouses });
});

test("P1 standalone preserves non-return staff country access and permissions", async t => {
  const request = await startMock(t, "paused");
  for (const [id, codes, permissions, access] of [
    [1, ["SA"], [], { mode: "specific", country_codes: ["SA"] }],
    [2, ["SA", "AE"], ["countries.manage"], { mode: "all" }],
    [3, [], [], { mode: "specific", country_codes: [] }],
  ]) {
    const response = await request("/dashboard/auth/profile", { headers: { Authorization: `Bearer rafal-local-staff-${id}` } });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.deepEqual(data.assigned_countries.map(c => c.code), codes);
    assert.deepEqual(data.country_access, access); assert.equal(data.default_country_code, codes[0] ?? null);
    assert.deepEqual(data.permissions, permissions); assert.deepEqual(data.roles, ["Super Admin"]);
    assert.deepEqual(data.return_access, { read_scope: "none", warehouse_ids: [] });
    if (id === 2) assert.equal(data.assigned_countries[1].status, "paused");
  }
});

test("P1 standalone rejects unauthorized profiles", async t => {
  const request = await startMock(t, "live");
  for (const authorization of [undefined, "Bearer rafal-local-staff-99", "Bearer rafal-local-customer-901", "Bearer invalid"]) {
    const response = await request("/dashboard/auth/profile", { headers: authorization ? { Authorization: authorization } : {} });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).success, false);
  }
});

test("dashboard banner edit maps public English artwork and isolates countries", async t => {
  const request = await startMock(t, "live");
  const headers = { Authorization: "Bearer rafal-local-staff-2", "X-Country-Code": "AE" };
  const home = async code => (await (await request("/home", { headers: { "X-Country-Code": code, "X-Locale": "en" } })).json()).data;
  const sa = await home("SA");
  const row = (await (await request("/dashboard/banners/2", { headers })).json()).data;
  assert.ok(row.image_en_url);
  const form = new FormData();
  form.set("title[ar]", "Fixture revised"); form.set("title[en]", "Updated UAE banner");
  form.set("is_active", "1"); form.set("remove_image_en", "1");
  const changed = await request("/dashboard/banners/2", { method: "PUT", headers, body: form });
  assert.equal(changed.status, 200);
  const ae = (await home("AE")).banners.find(row => row.id === 2);
  assert.equal(ae.title, "Updated UAE banner"); assert.equal(ae.image_url_en, null);
  assert.deepEqual((await home("SA")).banners, sa.banners);
  form.set("is_active", "0");
  assert.equal((await request("/dashboard/banners/2", { method: "PUT", headers, body: form })).status, 200);
  assert.ok(!(await home("AE")).banners.some(row => row.id === 2));
  assert.equal((await request("/dashboard/banners/2", { headers: { ...headers, Authorization: "Bearer rafal-local-staff-1" } })).status, 403);
  // Shared detail is also requested without a country by the existing dashboard service.
  assert.equal((await request("/dashboard/products/101", { headers: { Authorization: headers.Authorization } })).status, 200);
});

test("production cannot launch the standalone mock", async () => {
  const child = spawn(process.execPath, ["scripts/storefront-mock.mjs"], {
    env: { ...process.env, NODE_ENV: "production" }, stdio: "ignore",
  });
  const [code] = await once(child, "exit");
  assert.equal(code, 1);
});

test("visual fixtures exercise Home sections and scoped empty cart reads", async (t) => {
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
  assert.equal((await request("/cart", { headers: { "X-Country-Code": "AE" } })).status, 200);
  assert.equal((await request("/cart/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 422);
});

test("synthetic identity is shared while guest and customer carts remain country-owned", async (t) => {
  const request = await startMock(t, "live");
  const json = async (path, country, body, extra = {}, method = body ? "POST" : "GET") => {
    const response = await request(path, { method, headers: { "X-Country-Code": country, "Content-Type": "application/json", ...extra }, ...(body && { body: JSON.stringify(body) }) });
    assert.equal(response.status, 200, path);
    return (await response.json()).data;
  };
  const tokens = {};
  for (const country of ["SA", "AE"]) {
    const product = await json("/products/silver-name-necklace", country);
    const cart = await json("/cart/items", country, { city_id: country === "SA" ? 1 : 101, product_variant_id: product.variants[0].id, quantity: 1, personalization_text: "Demo", personalization_language: "en" });
    tokens[country] = cart.token;
    assert.equal(cart.items_count, 1);
    assert.equal(cart.totals.currency, country === "SA" ? "SAR" : "AED");
  }
  assert.notEqual(tokens.SA, tokens.AE);
  assert.equal((await request("/cart", { headers: { "X-Country-Code": "AE", "X-Cart-Token": tokens.SA } })).status, 422);
  const session = await json("/auth/phone/otp/verify", "SA", { phone: "+966501234567", otp: "123456" });
  const auth = { Authorization: `Bearer ${session.token}` };
  for (const country of ["SA", "AE"]) {
    assert.equal((await json("/auth/me", country, undefined, auth)).id, session.user.id);
    assert.equal((await json("/cart", country, undefined, auth)).items_count, 0);
    assert.equal((await json("/cart", country, undefined, { "X-Cart-Token": tokens[country] })).items_count, 1);
  }
  await json("/cart/merge", "AE", {}, { ...auth, "X-Cart-Token": tokens.AE });
  assert.equal((await json("/cart", "AE", undefined, auth)).items_count, 1);
  assert.equal((await json("/cart", "SA", undefined, auth)).items_count, 0);
});

test("legal fixture content belongs to the requested country", async (t) => {
  const request = await startMock(t, "live");
  for (const country of ["SA", "AE"]) for (const locale of ["ar", "en"]) {
    const response = await request("/pages/shipping-policy", { headers: { "X-Country-Code": country, "X-Locale": locale } });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.slug, "shipping-policy");
    assert.ok(data.content.includes(locale === "ar" ? (country === "SA" ? "السعودية" : "الإمارات") : (country === "SA" ? "Saudi Arabia" : "United Arab Emirates")));
  }
});

async function startMock(t, status, extraEnv = {}) {
  const child = spawn(process.execPath, ["scripts/storefront-mock.mjs"], {
    env: { ...process.env, NODE_ENV: "development", RAFAL_MOCK_PORT: "0", RAFAL_MOCK_UAE_STATUS: status, ...extraEnv },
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

test("shared wishlist, scoped addresses, checkout totals and historical order snapshots", async t => {
  const request = await startMock(t, "live");
  const headers = { Authorization: "Bearer rafal-local-customer-901", "X-Country-Code": "AE", "X-Locale": "en" };
  const read = async (path, options = {}) => {
    const response = await request(path, { headers, ...options });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    return body;
  };
  const ae = (await read("/wishlist")).data;
  assert.ok(ae.every(product => product.currency === "AED"));
  assert.equal((await read("/wishlist")).meta.unavailable[0].id, 102);
  await read("/wishlist/102", { method: "DELETE" });
  const sa = await read("/wishlist", { headers: { ...headers, "X-Country-Code": "SA" } });
  assert.ok(!sa.data.some(product => product.id === 102));
  const address = (await read("/addresses")).data[0];
  assert.equal(address.country_code, "AE");
  const foreign = await read("/addresses", { headers: { ...headers, "X-Country-Code": "SA" } });
  assert.notEqual(foreign.data[0].id, address.id);
  const json = body => ({ method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  await read("/cart/items", json({ city_id: 101, product_variant_id: 1010, quantity: 1, personalization_text: "Demo", personalization_language: "en" }));
  assert.equal((await request("/cart/items", json({ city_id: 102, product_variant_id: 1040, quantity: 1 }))).status, 422);
  const form = new FormData();
  form.set("city_id", "101"); form.set("address_id", String(address.id)); form.set("use_points", "0");
  const quote = (await read("/checkout/quote", { method: "POST", body: form })).data;
  assert.equal(quote.totals.currency, "AED");
  assert.equal(quote.totals.total, "207.50"); // 157.50 + existing Sprint 02 fee 25 + shipping 25
  assert.equal(quote.totals.loyalty, undefined);
  const methods = (await read("/checkout/payment-methods")).data;
  assert.deepEqual(Object.keys(methods), ["card", "apple_pay"]);
  form.set("use_points", "1");
  assert.equal((await request("/checkout/quote", { headers, method: "POST", body: form })).status, 422);
  form.set("use_points", "0"); form.set("shipping_method_id", "101"); form.set("payment_method", "card");
  const order = (await read("/checkout/place", { method: "POST", body: form })).data;
  assert.equal(order.money.currency, "AED"); assert.equal(order.country_code, "AE");
  assert.equal((await read("/cart")).data.items_count, 0);
  const history = (await read("/orders?country_code=SA")).data;
  assert.ok(history.every(order => order.currency === "SAR" && order.country_code === "SA"));
  assert.equal((await read(`/orders/${order.order_number}`, { headers: { ...headers, "X-Country-Code": "SA" } })).data.money.total, "207.50");
  assert.equal((await request(`/orders/${order.order_number}`, { headers: { ...headers, Authorization: "Bearer rafal-local-customer-902" } })).status, 404);
});

for (const outcome of ["failed", "cancelled"]) test(`synthetic ${outcome} payment retains cart and creates no order`, async t => {
  const request = await startMock(t, "live", { RAFAL_MOCK_CHECKOUT_RESULT: outcome });
  const headers = { Authorization: "Bearer rafal-local-customer-901", "X-Country-Code": "AE" };
  await request("/cart/items", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ city_id: 101, product_variant_id: 1010, quantity: 1, personalization_text: "Demo" }) });
  const address = (await (await request("/addresses", { headers })).json()).data[0];
  const form = new FormData();
  form.set("city_id", "101"); form.set("address_id", String(address.id)); form.set("shipping_method_id", "101"); form.set("payment_method", "card");
  const response = await request("/checkout/place", { headers, method: "POST", body: form });
  assert.equal(response.status, 422);
  assert.equal((await response.json()).code, `synthetic-payment-${outcome}`);
  assert.equal((await (await request("/cart", { headers })).json()).data.items_count, 1);
  assert.equal((await (await request("/orders", { headers })).json()).data.length, 1);
  await request("/dashboard/countries/AE/pause", { method: "POST", headers: { Authorization: "Bearer rafal-local-staff-2", "Content-Type": "application/json" }, body: JSON.stringify({ reason: "Planned fixture maintenance" }) });
  assert.equal((await (await request("/checkout/place", { headers, method: "POST", body: form })).json()).code, "store-paused");
});
