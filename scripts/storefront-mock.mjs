import { createServer } from "node:http";
import { createReturnHttp, returnStaff } from "./partial-returns/http.mjs";
import { applyReturnQaFixture } from "./partial-returns/qa-fixtures.mjs";
import { mockCustomerRequest } from "./mock-customer.mjs";
import { mockHomeContent, mockBannerRecords } from "./mock-home.mjs";
import { mockCommerceRequest } from "./mock-commerce.mjs";
import { mockAccountRequest, mockWishlistIds } from "./mock-account.mjs";
import { mockCheckoutRequest, mockOrdersRequest } from "./mock-checkout.mjs";
import { createMockCatalogue, listMockProducts, mockMarketProduct, mockProductAvailability,
  setMockProductAvailability, mockCountryPrices, setMockSale, mockDashboardProducts, mockDashboardProductDetail } from "./mock-catalogue.mjs";

if (process.env.NODE_ENV === "production") throw new Error("Development mock only.");
const returnOutcome = process.env.RAFAL_RETURN_PAYMENT_OUTCOME ?? "succeeded";
if (!["succeeded", "failed", "unknown", "processing"].includes(returnOutcome)) throw new Error("Invalid synthetic return outcome.");
const partialReturns = createReturnHttp({ outcomes: (_order, record) => returnOutcome === "failed" && record.attempts.length ? "succeeded" : returnOutcome });
applyReturnQaFixture(partialReturns.domain.ledger.get("RF-10517"), process.env.RAFAL_RETURN_QA_FIXTURE);
if (process.env.RAFAL_RETURN_TENDER === "cod") {
  partialReturns.domain.ledger.get("RF-10517").method = { kind: "bank_transfer", provider_label: null, masked_destination: null };
} else if (process.env.RAFAL_RETURN_TENDER && process.env.RAFAL_RETURN_TENDER !== "online") throw new Error("Invalid synthetic return tender.");
// IPC exists only when launched explicitly by the local test harness. No HTTP bootstrap.
if (process.send) process.on("message", message => {
  if (message?.type === "provision-return-guest") process.send({ type: "return-guest", ...partialReturns.provisionGuest() });
  if (message?.type === "revoke-return-guest") partialReturns.revokeGuest(message.credential);
});
const port = Number(process.env.RAFAL_MOCK_PORT ?? 3111);
const scenario = process.env.RAFAL_MOCK_UAE_STATUS ?? "live";
if (!["live", "draft", "paused"].includes(scenario)) throw new Error("Invalid UAE scenario.");
const origins = new Set((process.env.RAFAL_MOCK_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173").split(","));
for (const origin of origins) {
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("Mock CORS origins must be local HTTP origins.");
  }
}
const countries = [
  { code: "SA", name: { ar: "السعودية", en: "Saudi Arabia" }, currency: "SAR", dial_code: "+966", status: "live", is_main: true, vat_rate: 15 },
  { code: "AE", name: { ar: "الإمارات", en: "United Arab Emirates" }, currency: "AED", dial_code: "+971", status: scenario, is_main: false, vat_rate: process.env.RAFAL_MOCK_UAE_ZERO_VAT === "1" ? 0 : 5 },
].map((country) => ({ ...country, languages: ["ar", "en"], currency_decimals: 2 }));
const cities = {
  SA: [{ id: 1, ar: "الرياض", en: "Riyadh" }, { id: 2, ar: "جدة", en: "Jeddah" }],
  AE: [{ id: 101, ar: "دبي", en: "Dubai" }, { id: 102, ar: "أبو ظبي", en: "Abu Dhabi" }],
};
const stamp = "2026-01-01T00:00:00Z";
const staff = new Map([
  [1, { id: 1, name: "Saudi Fixture", email: "sa-only@example.invalid", roles: ["Super Admin"], country_access: { mode: "specific", country_codes: ["SA"] } }],
  [2, { id: 2, name: "Regional Fixture", email: "regional@example.invalid", roles: ["Super Admin"], country_access: { mode: "all" } }],
  [3, { id: 3, name: "No Country Fixture", email: "no-access@example.invalid", roles: ["Super Admin"], country_access: { mode: "specific", country_codes: [] } }],
  [4, { id: 4, name: "Editable Fixture", email: "editable@example.invalid", roles: ["Super Admin"], country_access: { mode: "specific", country_codes: ["SA"] } }],
]);
for (const actor of returnStaff) staff.set(actor.id, { id: actor.id, name: actor.name, email: actor.email, roles: [], country_access: { mode: "specific", country_codes: ["SA"] } });
const warehouse = { SA: { id: 1, name: "Riyadh fixture warehouse" }, AE: { id: 2, name: "Dubai fixture warehouse" } };
const orders = new Map(countries.map(({ code, currency }, index) => {
  const order = {
    id: index + 1, order_number: `MOCK-${code}-1`, display_number: `MOCK-${code}-1`, status: "new",
    customer: { type: "guest", name: "Fixture Buyer", email: "buyer@example.invalid", phone: "" },
    warehouse: warehouse[code], placed_at: stamp, items_count: 1, total: "100.00", currency,
    payment_status: "pending", is_gift: false, shipping_address: null,
    items: [{ id: 1, product_name: "Fixture item", variant_sku: "MOCK-1", quantity: 1,
      unit_price: "100.00", discount_amount: "0.00", line_total: "100.00" }],
    money: { subtotal: "100.00", discount_total: "0.00", shipping_fee: "0.00", personalization_total: "0.00",
      gift_wrap_fee: "0.00", vat_amount: "0.00", total: "100.00", currency },
    coupon: null, payment: { method: "cash_on_delivery", status: "pending", reference: null, paid_at: null },
    status_history: [], allowed_transitions: ["confirmed"], cancelled_at: null, created_at: stamp, updated_at: stamp,
  };
  return [code, order];
}));
const pageMeta = (total) => ({ current_page: 1, last_page: 1, per_page: 15, total });
const permissions = (admin) => returnStaff.find(actor => actor.id === admin.id)?.permissions ?? (admin.id === 2 ? ["countries.manage"] : []);
const managed = (country) => ({ ...country, odoo: { has_company: country.code !== "QA", mapping_complete: country.code !== "QA",
  vat_registration_number: country.code === "QA" ? null : "FIXTURE-ONLY", vat_inclusive: country.code === "QA" ? null : true, warning: null } });
const qatar = { code: "QA", name: { ar: "قطر", en: "Qatar" }, currency: "QAR", currency_decimals: 2,
  dial_code: "+974", status: "draft", is_main: false, vat_rate: null, languages: ["ar", "en"] };

async function readBody(request, type) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.startsWith(type)) throw new Error("Invalid content type");
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 16_384) throw new Error("Fixture body too large");
    chunks.push(chunk);
  }
  const body = new Response(Buffer.concat(chunks), { headers: { "Content-Type": contentType } });
  return type === "multipart/form-data" ? body.formData() : body.json();
}

function allowedCountries(admin) {
  return countries.filter(({ code }) => admin.country_access.mode === "all" || admin.country_access.country_codes.includes(code));
}

async function dashboard(request, url, language, ok, fail) {
  const { method } = request;
  const path = url.pathname;
  if (method === "POST" && path === "/dashboard/auth/login") {
    const form = await readBody(request, "multipart/form-data");
    const admin = [...staff.values()].find((row) => (row.id <= 3 || returnStaff.some(actor => actor.id === row.id)) && row.email === form.get("email"));
    if (!admin || form.get("password") !== "rafal-local-only") return fail(401, "invalid-fixture-credentials");
    return ok({ admin, token: `rafal-local-staff-${admin.id}`, roles: admin.roles, permissions: permissions(admin) });
  }
  const token = /^Bearer rafal-local-staff-([1235678])$/.exec(request.headers.authorization ?? "");
  const admin = token && staff.get(Number(token[1]));
  if (!admin) return fail(401, "fixture-auth-required");
  const assigned = allowedCountries(admin);
  if (method === "GET" && path === "/dashboard/auth/profile") {
    return ok({ admin, roles: admin.roles, permissions: permissions(admin), return_access: partialReturns.returnAccess(admin.id) ?? { read_scope: "none", warehouse_ids: [] }, country_access: admin.country_access,
      assigned_countries: assigned, default_country_code: assigned[0]?.code ?? null });
  }
  if (!assigned.length) return fail(403, "country-access-required");
  if (path === "/dashboard/countries" && method === "GET") return ok(countries.map(managed));
  if (path.startsWith("/dashboard/countries")) {
    if (!permissions(admin).includes("countries.manage")) return fail(403, "country-management-required");
    if (path === "/dashboard/countries/supported" && method === "GET") return ok([...countries.filter(({ code }) => code !== "QA"), qatar]);
    if (path === "/dashboard/countries" && method === "POST") {
      const body = await readBody(request, "application/json");
      if (body?.code !== "QA") return fail(422, "unsupported-fixture-country");
      if (countries.some(({ code }) => code === "QA")) return fail(409, "country-already-exists");
      countries.push({ ...qatar });
      return ok(managed(countries.at(-1)));
    }
    const match = /^\/dashboard\/countries\/([A-Z]{2})(?:\/(launch-checklist|launch|pause|resume))?$/.exec(path);
    const country = countries.find(({ code }) => code === match?.[1]);
    if (!country) return fail(404, "fixture-country-not-found");
    const command = match[2];
    if (method === "GET" && !command) return ok(managed(country));
    if (method === "GET" && command === "launch-checklist") return ok({ eligible_to_launch: country.code !== "QA",
      items: country.code === "QA" ? [{ code: "mapping", description: "Fixture mapping pending", state: "fail", severity: "blocking" }]
        : [{ code: "feed", description: "Fixture feed pending", state: "fail", severity: "warning" }] });
    if (method === "POST" && ["launch", "pause", "resume"].includes(command)) {
      const body = await readBody(request, "application/json");
      if (command === "pause" && (typeof body?.reason !== "string" || body.reason.trim().length < 10 || body.reason.trim().length > 250)) return fail(422, "invalid-pause-reason");
      if (country.is_main || country.code === "QA" || country.status !== ({ launch: "draft", pause: "live", resume: "paused" })[command]) return fail(422, "invalid-fixture-transition");
      country.status = command === "pause" ? "paused" : "live";
      return ok(managed(country));
    }
  }
  if (path === "/dashboard/banners" || /^\/dashboard\/banners\/\d+$/.test(path)) {
    const country = assigned.find(({ code }) => code === request.headers["x-country-code"]);
    if (!country) return fail(403, "country-not-assigned");
    const rows = mockBannerRecords(country);
    if (path === "/dashboard/banners" && method === "GET") return ok(rows, pageMeta(rows.length));
    const row = rows.find(item => item.id === Number(path.split("/").at(-1)));
    if (!row) return fail(404, "fixture-banner-not-found");
    if (method === "GET") return ok(row);
    if (method === "PUT") {
      const form = await readBody(request, "multipart/form-data");
      if (!form.get("title[ar]") || !["0", "1"].includes(form.get("is_active"))) return fail(422, "invalid-fixture-banner");
      // Image uploads and destination changes are deliberately outside this minimal fixture.
      if (form.has("image") || form.has("image_en")) return fail(422, "fixture-upload-unimplemented");
      row.title = { ar: form.get("title[ar]"), en: form.get("title[en]") || "" };
      row.is_active = form.get("is_active") === "1";
      if (form.get("remove_image_en") === "1") row.image_en_url = null;
      return ok(row);
    }
  }
  if (path.startsWith("/dashboard/products")) {
    const country = assigned.find(({ code }) => code === request.headers["x-country-code"]);
    const detail = /^\/dashboard\/products\/(\d+)$/.exec(path);
    if (detail && method === "GET") {
      if (request.headers["x-country-code"] && !country) return fail(403, "country-not-assigned");
      const row = mockMarketProduct(Number(detail[1]));
      return row ? ok(mockDashboardProductDetail(row, country ?? assigned[0])) : fail(404, "fixture-product-not-found");
    }
    if (method === "GET" && path === "/dashboard/products") {
      if (!country) return fail(403, "country-not-assigned");
      const rows = mockDashboardProducts(country).filter((row) =>
        (url.searchParams.get("missing_price") !== "1" || row.country_offer.state === "missing_price") &&
        (!url.searchParams.get("search") || `${row.sku} ${row.name.ar} ${row.name.en}`.toLowerCase().includes(url.searchParams.get("search").toLowerCase())));
      return ok(rows, pageMeta(rows.length));
    }
    const match = /^\/dashboard\/products\/(\d+)(?:\/variants\/(\d+))?\/(country-availability|country-prices|country-sale-price)$/.exec(path);
    const row = mockMarketProduct(Number(match?.[1]));
    if (!row) return fail(404, "fixture-product-not-found");
    if (match[3] === "country-availability" && !match[2]) {
      if (method === "GET") return ok(mockProductAvailability(row));
      if (method === "PUT") {
        const body = await readBody(request, "application/json");
        if (body?.mode !== "all" && !(body?.mode === "specific" && Array.isArray(body.country_codes) && body.country_codes.length && body.country_codes.every((code) => countries.some((item) => item.code === code)))) return fail(422, "invalid-product-availability");
        setMockProductAvailability(row, body.mode === "all" ? { mode: "all" } : { mode: "specific", country_codes: [...new Set(body.country_codes)] });
        return ok(mockProductAvailability(row));
      }
    }
    if (method === "GET" && match[3] === "country-prices" && !match[2]) return ok(mockCountryPrices(row, assigned));
    if (method === "PUT" && match[3] === "country-sale-price") {
      if (!country) return fail(403, "country-not-assigned");
      const variantId = match[2] ? Number(match[2]) : null;
      const offer = mockCountryPrices(row, [country]).find((offer) => variantId === null || offer.variant_id === variantId);
      if (!offer || offer.state !== "available") return fail(422, "unavailable-fixture-offer");
      const body = await readBody(request, "application/json");
      if (!body || !(body.sale_price === null || (typeof body.sale_price === "string" && /^\d{1,14}(?:\.\d{1,2})?$/.test(body.sale_price) && Number(body.sale_price) < Number(offer.regular_price))) ||
        !(body.sale_expires_at === null || (typeof body.sale_expires_at === "string" && Number.isFinite(Date.parse(body.sale_expires_at))))) return fail(422, "invalid-fixture-sale");
      setMockSale(row, country.code, variantId, { sale_price: body.sale_price, sale_expires_at: body.sale_expires_at });
      return ok(null);
    }
  }
  if (method === "GET" && path === "/dashboard/admins") return ok([...staff.values()], pageMeta(staff.size));
  if (method === "GET" && path === "/dashboard/roles") return ok([{ id: 1, name: "Super Admin", permissions: [] }], pageMeta(1));
  const staffMatch = /^\/dashboard\/admins\/(\d+)$/.exec(path);
  const staffId = Number(staffMatch?.[1]);
  if (staffMatch && !staff.has(staffId)) return fail(404, "fixture-admin-not-found");
  if (method === "GET" && staffMatch) return ok(staff.get(staffId));
  if ((method === "POST" && path === "/dashboard/admins") || (method === "PUT" && staffMatch)) {
    if (staffMatch && (staffId <= 3 || returnStaff.some(actor => actor.id === staffId))) return fail(403, "fixture-login-account-read-only");
    const form = await readBody(request, "multipart/form-data");
    const name = form.get("name"), email = form.get("email");
    const mode = form.get("country_access[mode]");
    const codes = [...new Set(form.getAll("country_access[country_codes][]"))];
    const roles = form.getAll("roles[]");
    const validCodes = codes.length > 0 && codes.every((code) => countries.some((item) => item.code === code));
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.endsWith(".invalid") ||
      !roles.length || roles.some((role) => typeof role !== "string" || !role) ||
      !["all", "specific"].includes(mode) ||
      (mode === "specific" && !validCodes)) {
      return fail(422, "invalid-fixture-assignment");
    }
    const id = staffId || Math.max(...staff.keys()) + 1;
    const record = { id, name, email, roles, country_access: mode === "all" ? { mode } : { mode, country_codes: codes } };
    staff.set(id, record);
    return ok(record);
  }
  const orderMatch = /^\/dashboard\/orders\/(\d+)(\/status)?$/.exec(path);
  if (orderMatch || ["/dashboard/orders", "/dashboard/orders/statuses", "/dashboard/warehouses"].includes(path)) {
    const country = assigned.find(({ code }) => code === request.headers["x-country-code"]);
    if (!country) return fail(403, "country-not-assigned");
    const order = orders.get(country.code);
    if (method === "GET" && path === "/dashboard/warehouses") {
      return ok([{ ...warehouse[country.code], is_active: true, created_at: stamp, updated_at: stamp }], pageMeta(1));
    }
    if (method === "GET" && path === "/dashboard/orders/statuses") {
      return ok([{ value: "new", label: language === "ar" ? "جديد" : "New", customer_status: "new" },
        { value: "confirmed", label: language === "ar" ? "مؤكد" : "Confirmed", customer_status: "confirmed" }]);
    }
    if (method === "GET" && path === "/dashboard/orders") {
      const rows = !url.searchParams.has("status") || url.searchParams.get("status") === order.status ? [order] : [];
      return ok(rows, pageMeta(rows.length));
    }
    if (orderMatch && Number(orderMatch[1]) !== order.id) return fail(404, "fixture-order-not-found");
    if (method === "GET" && orderMatch && !orderMatch[2]) return ok(order);
    if (method === "PATCH" && orderMatch?.[2]) {
      const body = await readBody(request, "application/json");
      if (!order.allowed_transitions.includes(body?.status)) return fail(422, "invalid-fixture-transition");
      const now = new Date().toISOString();
      order.status_history.push({ from_status: order.status, to_status: body.status, note: null,
        actor_type: "admin", actor_id: admin.id, actor_name: admin.name, created_at: now });
      order.status = body.status;
      order.allowed_transitions = [];
      order.updated_at = now;
      return ok(order);
    }
  }
  return fail(404, "mock-endpoint-unimplemented");
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  const send = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
      Vary: "Origin, X-Country-Code, X-Locale, Default-Language, Accept-Language" });
    response.end(JSON.stringify(body));
  };
  const fail = (status, code) => send(status, { success: false, code, message: code });
  const ok = (data, meta) => {
    const projected = partialReturns.orderList(request, new URL(request.url, "http://127.0.0.1"), data, meta);
    send(200, { success: true, message: "Development fixture", data: projected.data, ...(projected.meta && { meta: projected.meta }) });
  };
  if (origin && !origins.has(origin)) return fail(403, "origin-not-allowed");
  if (origin) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Default-Language, Accept-Language, X-Locale, Content-Type, X-Country-Code, Idempotency-Key");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (request.method === "OPTIONS") { response.writeHead(204); return response.end(); }
  const url = new URL(request.url, "http://127.0.0.1");
  const acceptLanguage = request.headers["accept-language"]?.split(/[,;-]/, 1)[0]?.trim();
  const language = request.headers["x-locale"] ?? request.headers["default-language"] ??
    (acceptLanguage === "en" ? "en" : "ar");
  if (language !== "ar" && language !== "en") return fail(422, "invalid-locale");
  if (await partialReturns.handle(request, url, response)) return;
  if (url.pathname.startsWith("/dashboard/")) {
    try { return await dashboard(request, url, language, ok, fail); }
    catch { return fail(400, "invalid-fixture-request"); }
  }
  try {
    if (await mockCustomerRequest(request, url, readBody, ok, fail)) return;
  } catch { return fail(400, "invalid-fixture-request"); }
  if (url.pathname === "/countries" && request.method === "GET") return ok(countries.filter((item) => item.status === "live"));
  const cityRoute = /^\/countries\/([A-Z]{2})\/cities$/.exec(url.pathname);
  const header = request.headers["x-country-code"];
  const code = cityRoute?.[1] ?? header ?? "SA";
  if (cityRoute && header && header !== code) return fail(422, "country-mismatch");
  const country = countries.find((item) => item.code === code && item.status === "live");
  if (!country) return fail(404, countries.some((item) => item.code === code && item.status === "paused")
    ? "store-paused" : "store-unavailable");
  const cityRows = (cities[code] ?? []).map((city) => ({
    id: city.id, name: city[language], region_id: city.id, country_code: code, is_active: true, is_covered: true,
  }));
  if (cityRoute) return ok(cityRows);
  const city = cityRows.find((item) => String(item.id) === url.searchParams.get("city_id"));
  if (!city && url.searchParams.has("city_id")) return fail(422, "city-country-mismatch");
  const catalogue = createMockCatalogue(countries, country, language, city?.id);
  const memberships = mockWishlistIds(request);
  catalogue.products.forEach(product => { product.is_wishlist = memberships.has(product.id); });
  try {
    if (await mockCommerceRequest(request, url, { countries, country, catalogue, cityRows, city, language }, readBody, ok, fail)) return;
    if (await mockAccountRequest(request, url, { countries, country, catalogue, cityRows, language }, readBody, ok, fail)) return;
    if (await mockCheckoutRequest(request, url, { countries, country, catalogue, cityRows, language }, readBody, ok, fail)) return;
    if (await mockOrdersRequest(request, url, { country, language }, ok, fail, readBody)) return;
    if (url.pathname === "/locations/resolve" && request.method === "POST") {
      const body = await readBody(request, "application/json");
      const selected = cityRows.find(city => city.id === body.city_id);
      return selected ? ok({ city: selected, region: { id: selected.region_id, name: selected.name }, warehouse_id: selected.id, in_coverage: true, message: null }) : fail(422, "city-country-mismatch");
    }
  } catch { return fail(400, "invalid-fixture-request"); }
  if (request.method !== "GET") return fail(405, "method-not-supported");
  if (url.pathname === "/regions") return ok(cityRows.map(city => ({ id: city.region_id, name: city.name, cities: [city] })));
  const legalPages = ["privacy-policy", "terms-and-conditions", "return-policy", "shipping-policy"];
  if (url.pathname.startsWith("/pages/")) {
    const slug = url.pathname.slice(7);
    const index = legalPages.indexOf(slug);
    if (index < 0) return fail(404, "page-not-found");
    const labels = language === "en"
      ? ["Privacy policy", "Terms and conditions", "Returns", "Shipping"]
      : ["سياسة الخصوصية", "الشروط والأحكام", "الاسترجاع", "الشحن"];
    return ok({ id: index + 1, slug, title: `${labels[index]} — ${country.name[language]}`,
      content: language === "en"
        ? `<p>Illustrative ${country.name.en} store content for local development. This is not a published legal policy.</p>`
        : `<p>محتوى تجريبي لمتجر ${country.name.ar} للتطوير المحلي فقط، وليس سياسة قانونية منشورة.</p>` });
  }
  if (url.pathname === "/products") {
    const list = listMockProducts(catalogue.products, url.searchParams);
    return ok(list.rows, list.meta);
  }
  const productPath = /^\/products\/([^/]+)(?:\/(related|complementary|reviews))?$/.exec(url.pathname);
  if (productPath) {
    let slug;
    try { slug = decodeURIComponent(productPath[1]); } catch { return fail(404, "product-not-found"); }
    if (productPath[2] === "reviews" && mockMarketProduct(Number(slug))) {
      return ok({ summary: { average: 0, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }, reviews: [] }, pageMeta(0));
    }
    if (!catalogue.exists(slug)) return fail(404, "product-not-found");
    if (productPath[2] === "related" || productPath[2] === "complementary") {
      const similar = catalogue.products.filter((row) => row.slug !== slug);
      return ok(productPath[2] === "related" ? similar.slice(0, 2) : similar.slice(2, 4));
    }
    const product = catalogue.find(slug);
    return product ? ok(product) : fail(404, "product-unavailable-in-country");
  }
  if (url.pathname === "/settings/public") return ok({ currency: country.currency, vat_rate: country.vat_rate,
    free_shipping_enabled: code === "SA", free_shipping_threshold: code === "SA" ? 200 : null, gift_wrap_enabled: false, gift_wrap_fee: 0,
    max_addresses_per_user: 5, max_cart_item_quantity: 10, otp_resend_cooldown_seconds: 60 });
  if (url.pathname === "/home") {
    return ok({
      location: { in_coverage: !!city, city: city ? { id: city.id, name: city.name } : null,
        region: city ? { id: city.region_id, name: city.name } : null, warehouse_id: city?.id ?? null, message: null },
      ...mockHomeContent(country, language, catalogue),
    });
  }
  if (url.pathname === "/categories") return ok(catalogue.categories, pageMeta(catalogue.categories.length));
  if (url.pathname.startsWith("/categories/")) {
    const category = catalogue.categories.find(({ slug }) => url.pathname === `/categories/${slug}`);
    return category ? ok(category) : fail(404, "category-not-found");
  }
  if (url.pathname === "/auth/me") return fail(401, "mock-auth-unavailable");
  return fail(404, "mock-endpoint-unimplemented");
});
server.listen(port, "127.0.0.1", () => console.log(`Storefront mock listening on http://127.0.0.1:${server.address().port}`));
