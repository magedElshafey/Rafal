import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient } from "@tanstack/react-query";
import ts from "typescript";

const require = createRequire(import.meta.url);
const spinner = await import("@phosphor-icons/react/dist/ssr/CircleNotch");
const root = process.cwd();
const plain = value => JSON.parse(JSON.stringify(value));
function loader(overrides = {}, globals = {}) {
  const modules = new Map();
  function load(relative) {
    const base = path.resolve(root, relative);
    const filename = [base + ".ts", base + ".tsx", base + "/index.ts"].find(existsSync);
    assert.ok(filename, relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = { exports: {} }; modules.set(filename, mod);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    vm.runInNewContext(outputText, { module: mod, exports: mod.exports, Headers, URL, FormData, AbortSignal, DOMException, setTimeout, process: { env: { NODE_ENV: "production" } }, ...globals, require: key => {
      if (key in overrides) return overrides[key];
      if (key === "server-only") return {};
      if (key === "@phosphor-icons/react/dist/ssr/CircleNotch") return spinner;
      if (key.startsWith("@/")) return load("src/" + key.slice(2));
      if (key.startsWith(".")) return load(path.resolve(path.dirname(filename), key));
      return require(key);
    } }, { filename }); return mod.exports;
  }
  return load;
}

// Synthetic full Cart fixtures derived from the supplied verified fragments.
// Item/gift metadata is test scaffolding, not captured backend/customer data.
function fixture(applied = true) {
  return { success: true, message: "Synthetic cart", data: {
    country_code: "SA", currency: { code: "SAR", symbol: "ر.س", decimals: 2 },
    token: "synthetic-cart", city: { id: 1, name: "Test" }, items_count: 2, lines_count: 1,
    items: [{ id: 1, quantity: 2, personalization: { text: "Test", language: "en" }, stock: { status: "ok", available: 5 }, availability: { city_id: 1, in_stock: true, available: 5 }, product: { id: 2, name: "Test", slug: "test", image: null, personalizable: true }, variant: { id: 3, sku: "TEST", attributes: {} }, unit_regular_price: "320.00", unit_price: "320.00", discount_active: false, personalization_fee: "0.00", line_total: "640.00" }],
    totals: { lines: [{ unit_regular_price: "320.00", unit_price: "320.00", discount_per_unit: "0.00", quantity: 2, line_subtotal: "640.00", personalization_fee: "0.00", line_total: "640.00", discount_active: false }], items_count: 2, lines_count: 1, subtotal: "640.00", product_discount_total: "0.00", personalization_total: "0.00", coupon_discount: "0.00", affiliate_discount: applied ? "64.00" : "0.00", discount_total: applied ? "64.00" : "0.00", taxable_amount: applied ? "576.00" : "640.00", total: applied ? "662.40" : "736.00", amount_due: applied ? "662.40" : "736.00", vat: { rate: "15.00", amount: applied ? "86.40" : "96.00" }, currency: "SAR", gift_wrap_fee: "0.00", shipping_fee: null, free_shipping: { enabled: false, threshold: null, qualifies: false, remaining: null }, affiliate_commission_base: "PRIVATE", loyalty_non_earning_amount: "64.00" },
    coupon: applied ? { code: "RAFALTESTA26", type: "affiliate", applied: true, percent: "10.00", discount: "64.00", commission: "PRIVATE" } : null,
    gift: { is_gift: true, is_anonymous: true, gift_message: "Gift", gift_wrap: true, recipient: { name: "Test", phone: "+966501234567", city: { id: 1, name: "Test" }, district: "Test", street_details: "Test" } },
  } };
}
test("store switches may read a foreign cart but never bypass its currency check", async () => {
  const payload = fixture(false);
  const load = loader({ "@/lib/api/server-api": { serverApi: { request: async () => payload } } });
  const { getCartDto } = load("src/features/cart/api/cart-api.server");
  const guest = { kind: "guest", token: "test" };
  await assert.rejects(getCartDto(guest, "en-KW"), { status: 409, code: "cart-country-conflict" });
  assert.equal((await getCartDto(guest, "en-KW", undefined, true)).data.country_code, "SA");
  payload.data.totals.currency = "KWD";
  await assert.rejects(getCartDto(guest, "en-KW", undefined, true), /Cart projection does not match/);
  await assert.rejects(getCartDto(guest, "en-SA"), /Cart projection does not match/);
});

function transportHarness(customer = false) {
  const state = { token: "synthetic-cart", customer: customer ? "synthetic-customer" : null, writes: [], calls: [], payload: fixture(), status: 200 };
  const load = loader({
    "@/config/server-env": { serverEnv: { apiBaseUrl: new URL("https://synthetic.invalid/api/v1") } },
    "next/headers": { cookies: async () => ({ get: key => { const value = key === "rafal_auth_access_token" ? state.customer : ["rafal_cart_token", "rafal_cart_token_SA"].includes(key) ? state.token : undefined; return value ? { value } : undefined; }, set: (...args) => { state.writes.push(args); if (args[0] === "rafal_cart_token") state.token = args[1]; if (args[0] === "rafal_auth_access_token") state.customer = args[1] || null; }, delete: key => { if (key === "rafal_auth_access_token") state.customer = null; } }) },
  }, { fetch: async (url, options) => { state.calls.push({ url: String(url), ...options }); return Response.json(state.payload, { status: state.status }); } });
  return { state, load, ...load("src/features/cart/actions/cart-coupons") };
}
for (const customer of [false, true]) test(`${customer ? "customer" : "guest"} apply, GET persistence and removal use exclusive server identity and JSON`, async () => {
  const { state, load, applyCartCoupon, removeCartCoupon } = transportHarness(customer);
  const applied = await applyCartCoupon(" RAFALTESTA26 ", "ar-SA"); assert.equal(applied.ok, true);
  assert.equal(applied.cart.coupon.type, "affiliate");
  assert.equal(state.calls[0].method, "POST"); assert.deepEqual(JSON.parse(state.calls[0].body), { code: "RAFALTESTA26" });
  assert.match(state.calls[0].headers.get("Content-Type"), /application\/json/);
  const boundary = load("src/features/cart/server/cart-boundary");
  assert.deepEqual(plain(await boundary.getCurrentCart("ar-SA")), plain(applied.cart));
  state.payload = fixture(false);
  const removed = await removeCartCoupon("ar-SA"); assert.equal(removed.ok, true); assert.equal(removed.cart.coupon, null); assert.equal(removed.cart.summary.amountDue.amount, "736.00");
  assert.equal(state.calls[2].method, "DELETE"); assert.equal(state.calls[2].body, undefined);
  assert.equal((await boundary.getCurrentCart("ar-SA")).coupon, null);
  for (const call of state.calls) {
    assert.equal(call.headers.get("Authorization"), customer ? "Bearer synthetic-customer" : null);
    assert.equal(call.headers.get("X-Cart-Token"), customer ? null : "synthetic-cart");
    assert.equal(call.headers.get("Accept-Language"), "ar");
  }
  assert.ok(!JSON.stringify(applied).includes("synthetic-cart")); assert.ok(!JSON.stringify(applied).includes("PRIVATE"));
  assert.deepEqual(plain(applied.cart.lines), plain(removed.cart.lines)); assert.deepEqual(plain(applied.cart.gift), plain(removed.cart.gift));
});
test("returned guest token uses established secure cookie persistence; customer never overwrites guest cookie", async () => {
  for (const customer of [false, true]) for (const remove of [false, true]) {
    const { state, applyCartCoupon, removeCartCoupon } = transportHarness(customer); state.token = null; state.payload.data.token = "new-synthetic-cart";
    assert.equal((await (remove ? removeCartCoupon("en-SA") : applyCartCoupon("CODE", "en-SA"))).ok, true);
    assert.equal(state.writes.length, customer ? 0 : 1);
    if (!customer) assert.deepEqual(plain(state.writes[0]), ["rafal_cart_token", "new-synthetic-cart", { httpOnly: true, path: "/", sameSite: "lax", secure: true }]);
  }
});
test("safe code errors are retained, HTML/internal errors excluded, 403 is not expired authentication", async () => {
  const { state, applyCartCoupon } = transportHarness(true);
  for (const status of [400, 403, 409, 422]) {
    state.status = status; state.payload = { success: false, message: "private", errors: { code: ["Only one code can be used"] } };
    const result = await applyCartCoupon("OTHER", "en-SA"); assert.equal(result.error.message, "Only one code can be used"); assert.equal(result.error.code, "rejected"); assert.equal(state.customer, "synthetic-customer");
  }
  for (const message of ["<b>Internal</b>", "SQLSTATE private", "Exception private"]) {
    state.payload.errors.code = [message]; assert.equal((await applyCartCoupon("OTHER", "en-SA")).error.message, undefined);
  }
  state.status = 401; assert.equal((await applyCartCoupon("OTHER", "en-SA")).error.code, "unauthorized"); assert.equal(state.customer, null);
});
test("malformed success and server failure do not retry or leak private response data", async () => {
  for (const status of [200, 503]) {
    const { state, applyCartCoupon } = transportHarness(); state.status = status; state.payload = { success: true, data: { private: "PRIVATE" } };
    const result = await applyCartCoupon("CODE", "en-SA"); assert.equal(result.error.code, "service-unavailable"); assert.equal(state.calls.length, 1); assert.ok(!JSON.stringify(result).includes("PRIVATE"));
  }
});
test("verified financial strings, VAT amount and legacy VAT remain exact; optional malformed fields fail", () => {
  const load = loader(); const { parseCartResponse: parse } = load("src/features/cart/api/parse-cart-dto"); const { mapCartData: map } = load("src/features/cart/api/cart-mapper");
  const data = fixture(); const cart = map(parse(data).data);
  for (const [key, expected] of Object.entries({ subtotal: "640.00", couponDiscount: "0.00", affiliateDiscount: "64.00", discountTotal: "64.00", taxableAmount: "576.00", total: "662.40", amountDue: "662.40" })) assert.equal(cart.summary[key].amount, expected);
  assert.equal(cart.summary.vat.includedAmount.amount, "86.40");
  data.data.totals.vat = { rate: "15.00", included_amount: "86.40" }; assert.deepEqual(plain(map(parse(data).data)), plain(cart));
  for (const key of ["affiliate_discount", "discount_total", "taxable_amount", "amount_due"]) {
    const value = fixture(); value.data.totals[key] = "64.000000000000000001"; assert.equal(parse(value).data.totals[key], "64.000000000000000001");
    value.data.totals[key] = null; assert.throws(() => parse(value)); delete value.data.totals[key]; assert.doesNotThrow(() => parse(value));
  }
});
test("coupon snapshots replace canonical Query state and invalidate city projections without changing items/gift", () => {
  const load = loader(); const { mapCartData } = load("src/features/cart/api/cart-mapper"); const { parseCartResponse } = load("src/features/cart/api/parse-cart-dto");
  const { currentCartQueryKey: key, setCurrentCartQueryData: set } = load("src/features/cart/api/cart-query"); const client = new QueryClient();
  const cart = mapCartData(parseCartResponse(fixture()).data);
  client.setQueryData(key("en", 1), cart); set(client, "en", cart);
  assert.equal(client.getQueryData(key("en", null)).coupon.code, "RAFALTESTA26"); assert.equal(client.getQueryState(key("en", 1)).isInvalidated, true);
  assert.equal(client.getQueryData(key("en", null)).lines[0].availability, undefined);
  const removed = mapCartData(parseCartResponse(fixture(false)).data); set(client, "en", removed);
  assert.equal(client.getQueryData(key("en", null)).coupon, null); assert.deepEqual(plain(client.getQueryData(key("en", null)).gift), plain(cart.gift)); client.clear();
});

function uiHarness(coupon = null, response = { ok: true }, readFails = false, props = {}) {
  let cursor = 0; const slots = []; const refs = []; let refCursor = 0;
  const mutations = []; const events = []; const jobs = [];
  const client = { cancelQueries: async () => events.push("cancel"), fetchQuery: async () => { events.push("GET"); if (readFails) throw Error("offline"); return { coupon }; } };
  const load = loader({
    react: { ...React, useId: () => "test", useMemo: fn => fn(), useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], v => { slots[i] = v; }]; }, useRef: value => { const i = refCursor++; return refs[i] ?? (refs[i] = { current: value }); } },
    "@tanstack/react-query": { useQueryClient: () => client, useMutation: options => { mutations.push(options); return { isPending: false, mutate: value => { events.push("mutation"); jobs.push((async () => { try { const result = await options.mutationFn(value); await options.onSuccess(result); } catch (e) { await options.onError(e); } finally { options.onSettled(); } })()); } }; } },
    "@/features/cart/actions/cart-coupons": { applyCartCoupon: async () => { events.push("POST"); return response; }, removeCartCoupon: async () => { events.push("DELETE"); return response; } },
    "@/features/cart/api/cart-query": { currentCartQueryKey: () => ["cart"], currentCartQueryOptions: () => ({}), setCurrentCartQueryData: () => events.push("canonical") },
    "@/i18n/navigation": { useRouter: () => ({ refresh: () => events.push("router-refresh") }) },
  }, { window: { location: { reload: () => events.push("reload") } } });
  const View = load("src/features/cart/components/cart-coupon").CartCoupon;
  const copy = JSON.parse(readFileSync("src/messages/en/common.json", "utf8")).cartPage.coupon;
  const render = () => { cursor = 0; refCursor = 0; return View({ coupon, copy, locale: "en", currency: "SAR", availableCoupons: [], cityTransitionLocked: false, discoveryFailed: false, ...props }); };
  const find = (node, predicate) => { if (!node || typeof node !== "object") return null; if (predicate(node)) return node; return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean); };
  return { render, find, events, slots, mutations, jobs, copy };
}
test("applied Affiliate displays code, percentage and amount; both same-case and different-code submissions send no POST", () => {
  const coupon = { code: "RAFALTESTA26", type: "affiliate", applied: true, percent: "10.00", discount: { amount: "64.00", currency: "SAR" } };
  const h = uiHarness(coupon); const tree = h.render(); const html = renderToStaticMarkup(tree);
  assert.match(html, /RAFALTESTA26/); assert.match(html, /10%/); assert.match(html, /64/); assert.ok(!html.includes("undefined"));
  for (const code of ["rafaltesta26", "OTHER"]) { h.slots[0] = code; h.find(h.render(), n => n.type === "form").props.onSubmit({ preventDefault() {} }); }
  assert.equal(h.events.length, 0); assert.equal(h.slots[1].message, h.copy.oneCode);
});
test("invalid Affiliate coupon shows a quiet updated-total notice without retry or discount", () => {
  const h = uiHarness({ code: "ALI50", applied: false, reason: "Coupon not found." });
  const tree = h.render();
  const html = renderToStaticMarkup(tree);
  assert.ok(html.includes(h.copy.invalidated));
  assert.ok(html.includes('role="status"'));
  assert.equal(html.includes(h.copy.applied), false);
  assert.equal(h.find(tree, n => n.props?.children === h.copy.refresh), undefined);
  assert.ok(h.find(tree, n => n.type === "form"));
  assert.deepEqual(h.events, []);
});
test("double submit sends one POST; uncertain mutation reconciles and remains locked even if GET succeeds", async () => {
  for (const readFails of [true, false]) {
    const h = uiHarness(null, { ok: false, error: { code: "service-unavailable" } }, readFails);
    h.render(); h.slots[0] = "CODE"; const submit = h.find(h.render(), n => n.type === "form").props.onSubmit;
    submit({ preventDefault() {} }); submit({ preventDefault() {} }); await Promise.all(h.jobs);
    assert.equal(h.events.filter(e => e === "POST").length, 1); assert.equal(h.events.filter(e => e === "GET").length, 1);
    const tree = h.render(); h.find(tree, n => n.type === "form").props.onSubmit({ preventDefault() {} });
    assert.equal(h.events.filter(e => e === "POST").length, 1);
    h.find(tree, n => n.props?.children === h.copy.refresh).props.onClick(); assert.ok(h.events.includes("reload"));
    assert.ok(h.mutations.every(m => m.retry === false));
  }
});

test("city transitions block coupon writes and Affiliate codes never enter discovery", () => {
  const h = uiHarness(null, undefined, false, { cityTransitionLocked: true, availableCoupons: [{ type: "affiliate", code: "PRIVATE-CODE", currency: { code: "SAR", symbol: "ر.س", decimals: 2 } }] });
  h.render(); h.slots[0] = "CODE"; const tree = h.render();
  h.find(tree, n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(h.events.length, 0); assert.ok(!renderToStaticMarkup(tree).includes("PRIVATE-CODE"));
});

test("uncertain removal reads Cart once and does not replay DELETE", async () => {
  const coupon = { code: "TEST", type: "affiliate", applied: true, percent: "10.00", discount: { amount: "64", currency: "SAR" } };
  const h = uiHarness(coupon, { ok: false, error: { code: "service-unavailable" } });
  const button = h.find(h.render(), n => n.props?.children === h.copy.remove);
  button.props.onClick(); button.props.onClick(); await Promise.all(h.jobs);
  assert.equal(h.events.filter(e => e === "DELETE").length, 1); assert.equal(h.events.filter(e => e === "GET").length, 1);
  h.find(h.render(), n => n.props?.children === h.copy.remove).props.onClick();
  assert.equal(h.events.filter(e => e === "DELETE").length, 1);
});

test("successful coupon writes update canonical state; business rejection leaves the current snapshot intact", async () => {
  const coupon = { code: "TEST", type: "affiliate", applied: true, percent: "10.00", discount: { amount: "64", currency: "SAR" } };
  for (const remove of [false, true]) {
    const h = uiHarness(remove ? coupon : null, { ok: true, cart: { coupon: remove ? null : coupon } });
    h.render(); h.slots[0] = "TEST";
    const tree = h.render();
    if (remove) h.find(tree, node => node.props?.children === h.copy.remove).props.onClick();
    else h.find(tree, node => node.type === "form").props.onSubmit({ preventDefault() {} });
    await Promise.all(h.jobs);
    assert.equal(h.events.filter(event => event === "canonical").length, 1);
    assert.equal(h.events.includes("GET"), false);
  }
  const h = uiHarness(null, { ok: false, error: { code: "rejected", message: "Only one code can be used" } });
  h.render(); h.slots[0] = "OTHER";
  h.find(h.render(), node => node.type === "form").props.onSubmit({ preventDefault() {} });
  await Promise.all(h.jobs);
  assert.equal(h.events.includes("canonical"), false);
  assert.ok(renderToStaticMarkup(h.render()).includes("Only one code can be used"));
});

test("Affiliate and Store coupon applied states remain localized and keyboard-accessible", () => {
  for (const locale of ["ar", "en"]) for (const type of [undefined, "fixed", "percent", "affiliate"]) {
    const copy = JSON.parse(readFileSync(`src/messages/${locale}/common.json`, "utf8")).cartPage.coupon;
    const coupon = { code: "CODE10", applied: true, discount: { amount: "64.00", currency: "SAR" }, ...(type === "affiliate" ? { type, percent: "10.00" } : { type, name: "Store coupon" }) };
    const h = uiHarness(coupon, undefined, false, { locale, copy });
    const html = renderToStaticMarkup(h.render());
    assert.ok(html.includes(copy.applied));
    assert.ok(html.includes(`${copy.removeAction} CODE10`));
    assert.ok(html.includes(type === "affiliate" ? copy.affiliateDiscount : "Store coupon"));
    assert.ok(!html.includes("undefined"));
  }
});
