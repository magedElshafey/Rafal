import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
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
    vm.runInNewContext(outputText, { module: mod, exports: mod.exports, Headers, URL, URLSearchParams, Request, Response, FormData, AbortSignal, DOMException, setTimeout, process: { env: { NODE_ENV: "production" } }, ...globals, require: key => {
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

// Synthetic Checkout envelopes inspired by verified Cart financial fragments.
// These are NOT captured or verified live Affiliate Checkout Quote responses.
function fixture(affiliate = true, loyalty = false) {
  return { success: true, message: "Synthetic quote", data: {
    totals: { lines: [], items_count: 1, lines_count: 1, subtotal: "640.00", product_discount_total: "0.00", personalization_total: "0.00", coupon_discount: "0.00", gift_wrap_fee: "0.00", shipping_fee: "0.00", free_shipping: { enabled: false, threshold: null, qualifies: false, remaining: null }, total: affiliate ? "662.40" : "736.00", vat: { rate: "15.00", amount: affiliate ? "86.40" : "96.00" }, currency: "SAR",
      ...(affiliate ? { affiliate_discount: "64.00", discount_total: "64.00", taxable_amount: "576.00", amount_due: loyalty ? "652.40" : "662.40" } : {}),
      ...(loyalty ? { loyalty: { available: 100, usable: 100, points_used: 100, amount_applied: "10.00", amount_due: "652.40", disabled_reason: null } } : {}),
      affiliate_commission_base: "PRIVATE",
    }, shipping_options: [{ id: 1, code: "delivery", name: "Delivery", eta_label: "Soon", price: "0.00", fee: "0.00", is_free: true, is_pickup: false }], fulfillable: true, warehouse: null, unavailable_lines: [], coupon: affiliate ? { code: "RAFALTESTA26", valid: true, reason: null } : null, location: { in_coverage: true, city: { id: 1, name: "Test" } },
  } };
}
const source = loader();
const { parseCheckoutQuoteResponse: parse } = source("src/features/checkout/api/parse-checkout-dto");
const { mapCheckoutQuote } = source("src/features/checkout/api/checkout-mapper");
const map = payload => mapCheckoutQuote(parse(payload).data);
const request = { destination: { kind: "one-time-address", address: { recipientName: "Synthetic", recipientPhone: "0501234567", cityId: 1, district: "Test", streetDetails: "Test" } }, shippingMethodId: 1, usePoints: 0 };

test("Affiliate financial fields remain exact and private fields are excluded", () => {
  const input = fixture(); const result = map(input);
  for (const [key, value] of Object.entries({ affiliateDiscount: "64.00", discountTotal: "64.00", taxableAmount: "576.00", total: "662.40", amountDue: "662.40" })) assert.equal(result.totals[key], value);
  assert.equal(result.totals.vat.amount, "86.40"); assert.ok(!JSON.stringify(result).includes("PRIVATE"));
  for (const [dto, domain] of [["affiliate_discount", "affiliateDiscount"], ["discount_total", "discountTotal"], ["taxable_amount", "taxableAmount"], ["amount_due", "amountDue"]]) {
    input.data.totals[dto] = "64.000000000000000001"; assert.equal(map(input).totals[domain], "64.000000000000000001");
    for (const bad of ["invalid", -1, {}, "-1", "Infinity"]) { const malformed = fixture(); malformed.data.totals[dto] = bad; assert.throws(() => map(malformed)); }
  }
});
test("legacy quotes and existing nullable amount due remain supported without invented Affiliate values", () => {
  const input = fixture(false); const legacy = map(input);
  for (const key of ["affiliateDiscount", "discountTotal", "taxableAmount"]) assert.equal(key in legacy.totals, false);
  assert.equal(legacy.totals.amountDue, null);
  input.data.totals.amount_due = null; assert.equal(map(input).totals.amountDue, null);
  for (const field of ["affiliate_discount", "discount_total", "taxable_amount"]) { const value = fixture(false); value.data.totals[field] = null; assert.throws(() => map(value)); }
  const vat = fixture(); vat.data.totals.vat = { rate: "15.00", included_amount: "86.40" }; assert.throws(() => map(vat));
});
test("Quote coupon validity/reason are retained without borrowing the Cart coupon shape", () => {
  const input = fixture(); input.data.coupon = { code: "RAFALTESTA26", valid: false, reason: "Unavailable", type: "affiliate", percent: "10.00", commission: "PRIVATE" };
  assert.deepEqual(plain(map(input).coupon), { code: "RAFALTESTA26", valid: false, reason: "Unavailable" });
  input.data.coupon = { code: "STORE", valid: true, reason: null }; assert.equal(map(input).coupon.code, "STORE");
});

test("Phase 03 quote retains backend first-order discount and standard versus express prices", () => {
  const input = fixture(false);
  input.data.totals.first_order_discount = { percent: "10.00", amount: "40.0000001", order_number_in_offer: 1, orders_in_offer: 3 };
  input.data.totals.first_order_discount_amount = "40.0000001";
  input.data.totals.free_shipping_by_products = true;
  input.data.shipping_options.push({ id: 2, code: "express", name: "Express", eta_label: "Soon", price: "25.00", fee: "20.00", is_free: false, is_pickup: false });
  const quote = map(input);
  assert.equal(quote.totals.firstOrderDiscount.amount, "40.0000001");
  assert.equal(quote.totals.firstOrderDiscountAmount, "40.0000001");
  assert.equal(quote.totals.freeShippingByProducts, true);
  assert.deepEqual(quote.shippingOptions.map(option => option.price), ["0.00", "25.00"]);
  assert.equal(quote.totals.total, "736.00");
  const text = copy("en");
  const standard = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: text, hasDestination: true, isLoading: false, items: [], locale: "en", quote, selectedShippingMethodId: 1 }));
  const express = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: text, hasDestination: true, isLoading: false, items: [], locale: "en", quote, selectedShippingMethodId: 2 }));
  assert.ok(standard.includes(text.freeShippingPrice));
  assert.ok(express.includes(new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(25)));
  assert.equal(express.split(text.firstOrderDiscount.replace("{percent}", "10.00")).length - 1, 1);
  assert.ok(express.includes(new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(736)));
  input.data.totals.first_order_discount = null;
  assert.equal(map(input).totals.firstOrderDiscount, null);
  input.data.totals.free_shipping_by_products = false;
  input.data.shipping_options[0].price = "12.00";
  const mixed = map(input);
  const mixedSummary = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: text, hasDestination: true, isLoading: false, items: [], locale: "en", quote: mixed, selectedShippingMethodId: 1 }));
  assert.ok(mixedSummary.includes(new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(12)));
  assert.ok(!mixedSummary.includes(text.freeShippingPrice));
});

test("COD quote keeps backend fee, VAT, total and availability without local addition", () => {
  const input = fixture(false);
  input.data.totals.cod_fee = "10.00";
  input.data.totals.vat.amount = "97.50";
  input.data.totals.total = "747.50";
  input.data.totals.amount_due = "747.50";
  input.data.cod = { enabled: true, available: true, reason: null, message: null, fee: "10.00", max_order_amount: "1000.00" };
  const quote = map(input);
  assert.equal(quote.totals.codFee, "10.00");
  assert.equal(quote.totals.total, "747.50");
  assert.equal(quote.totals.vat.amount, "97.50");
  assert.equal(quote.cod.available, true);
  const html = renderToStaticMarkup(React.createElement(CheckoutSummary, {
    copy: copy("en"), hasDestination: true, isLoading: false, items: [], locale: "en", quote,
  }));
  assert.ok(html.includes(copy("en").codFee));
  assert.ok(html.includes(new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(11.5)));
  assert.ok(!html.includes(copy("en").rounding));
  assert.ok(html.includes(new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(747.5)));
  input.data.totals.cod_fee = "0.00";
  input.data.totals.total = "736.00";
  input.data.cod = { ...input.data.cod, available: false, reason: "amount_exceeds_max", message: "Unavailable" };
  assert.equal(map(input).cod.available, false);
  assert.equal(map(input).totals.total, "736.00");
});
test("COD and first-order rows reconcile without artificial KWD rounding", () => {
  const input = fixture(false);
  Object.assign(input.data.totals, { subtotal: "100.000", cod_fee: "5.000", total: "109.250",
    currency: "KWD", vat: { rate: "15.00", amount: "14.250" },
    first_order_discount: { percent: "10.00", amount: "10.000", order_number_in_offer: 1, orders_in_offer: 3 },
    first_order_discount_amount: "10.000" });
  const quote = map(input);
  const html = renderToStaticMarkup(React.createElement(CheckoutSummary, {
    copy: copy("en"), hasDestination: true, isLoading: false, items: [], locale: "en", quote,
  }));
  assert.ok(html.includes(new Intl.NumberFormat("en", { style: "currency", currency: "KWD" }).format(5.75)));
  assert.ok(html.includes(new Intl.NumberFormat("en", { style: "currency", currency: "KWD" }).format(109.25)));
  assert.ok(!html.includes(copy("en").rounding));
});
test("Loyalty coexists and duplicate due fields compare exact decimals, not rounded numbers", () => {
  const value = fixture(true, true); assert.equal(map(value).totals.loyalty.amountApplied, "10.00");
  value.data.totals.amount_due = "0652.400"; assert.equal(map(value).totals.amountDue, "0652.400");
  value.data.totals.amount_due = "652.400000000000000001"; assert.throws(() => map(value));
});
const ui = loader({
  "@/components/ui/icons": { ChevronDownIcon: () => null },
  "@/components/ui/app-image": { AppImage: () => null },
  "@/components/ui/variant-attribute-value": { VariantAttributeValue: () => null },
  "@/i18n/navigation": { Link: "a" },
});
const { CheckoutSummary } = ui("src/features/checkout/components/checkout-summary");
const copy = locale => JSON.parse(readFileSync(`src/messages/${locale}/common.json`, "utf8")).checkoutPage.summary;
test("zero-VAT summary omits tax row and preserves three-decimal backend currency amounts", () => {
  const quote = map(fixture(false));
  quote.totals.currency = "KWD";
  quote.totals.vat = { rate: "0", amount: "0.000" };
  quote.totals.total = "12.345";
  quote.totals.amountDue = "12.345";
  const text = copy("en");
  const html = renderToStaticMarkup(React.createElement(CheckoutSummary, {
    copy: text, hasDestination: true, isLoading: false, items: [], locale: "en-AE", quote,
  }));
  assert.ok(!html.includes(text.vat.replace("{rate}", "0")));
  assert.ok(html.includes(new Intl.NumberFormat("en-AE", { style: "currency", currency: "KWD" }).format(12.345)));
  assert.equal(quote.totals.total, "12.345");
});
for (const locale of ["ar", "en"]) test(`${locale} summary uses one inclusive Affiliate discount, authoritative total/due and Loyalty tender`, () => {
  for (const loyalty of [false, true]) {
    const quote = map(fixture(true, loyalty)); const before = JSON.stringify(quote); const text = copy(locale);
    const html = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: text, hasDestination: true, isLoading: false, items: [], locale, quote, ...(loyalty ? { loyaltyLabels: { applied: "Loyalty tender", due: text.amountDue } } : {}) }));
    const money = amount => new Intl.NumberFormat(locale, { style: "currency", currency: "SAR" }).format(amount);
    assert.equal(html.split(text.affiliateDiscount).length - 1, 1);
    assert.ok(html.includes(money(73.6))); assert.ok(html.includes(money(86.4))); assert.ok(html.includes(money(662.4)));
    assert.ok(html.includes(money(loyalty ? 652.4 : 662.4))); assert.ok(html.includes(text.amountDue));
    assert.ok(!html.includes(text.couponDiscount)); assert.ok(!html.includes(text.rounding)); assert.equal(JSON.stringify(quote), before);
    if (loyalty) assert.ok(html.includes(money(10)));
  }
  const store = map(fixture(false)); store.totals.couponDiscount = "20.00";
  const html = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: copy(locale), hasDestination: true, isLoading: false, items: [], locale, quote: store }));
  assert.ok(html.includes(copy(locale).couponDiscount)); assert.ok(!html.includes(copy(locale).affiliateDiscount));
});

function boundaryHarness(customer) {
  const state = { status: 200, calls: [], payload: fixture(true, customer), token: "synthetic-guest", customer: customer ? "synthetic-customer" : null };
  const load = loader({
    "@/config/server-env": { serverEnv: { apiBaseUrl: new URL("https://synthetic.invalid/api/v1") } },
    "next/headers": { cookies: async () => ({ get: key => { const value = key === "rafal_auth_access_token" ? state.customer : key === "rafal_cart_token" ? state.token : null; return value ? { value } : undefined; } }) },
  }, { fetch: async (url, options) => { state.calls.push({ url: String(url), ...options }); return Response.json(state.payload, { status: state.status }); } });
  return { state, load, POST: load("src/app/api/checkout/quote/route").POST };
}
for (const customer of [false, true]) test(`${customer ? "customer" : "guest"} real Quote route/transport preserves identity and multipart serialization`, async () => {
  const { state, POST } = boundaryHarness(customer);
  const result = await POST(new Request("https://store.invalid/api/checkout/quote?locale=ar-SA", { method: "POST", body: JSON.stringify(request) }));
  assert.equal(result.status, 200); const quote = await result.json(); assert.equal(quote.totals.affiliateDiscount, "64.00"); assert.ok(!JSON.stringify(quote).includes("synthetic-guest"));
  const wire = state.calls[0]; assert.equal(wire.method, "POST"); assert.equal(wire.headers.get("Authorization"), customer ? "Bearer synthetic-customer" : null); assert.equal(wire.headers.get("X-Cart-Token"), customer ? null : "synthetic-guest");
  assert.equal(wire.headers.get("Accept-Language"), "ar"); assert.equal(wire.headers.get("Content-Type"), null); assert.equal(wire.body.get("shipping_method_id"), "1"); assert.equal(wire.body.get("use_points"), "0"); assert.equal(state.calls.length, 1);
});
test("COD quote request sends the selected method through the existing boundary", async () => {
  const { state, POST } = boundaryHarness(true);
  state.payload.data.cod = { enabled: true, available: true, reason: null, message: null, fee: "10.00", max_order_amount: null };
  state.payload.data.totals.cod_fee = "10.00";
  const response = await POST(new Request("https://store.invalid/api/checkout/quote?locale=en-SA", {
    method: "POST", body: JSON.stringify({ ...request, paymentMethod: "cod" }),
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).cod.available, true);
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].body.get("payment_method"), "cod");
});
test("upstream 409 crosses private route and browser boundary without leaking internal errors or retrying", async () => {
  const h = boundaryHarness(false); h.state.status = 409; h.state.payload = { success: false, message: "SQLSTATE PRIVATE", errors: { totals: { affiliate_commission_base: "PRIVATE" } } };
  let browserCalls = 0;
  const browser = loader({}, { fetch: async (_url, options) => { browserCalls++; return h.POST(new Request("https://store.invalid/api/checkout/quote?locale=en-SA", options)); } });
  const { checkoutQuoteQueryOptions } = browser("src/features/checkout/api/checkout-query");
  const options = checkoutQuoteQueryOptions("en-SA", request);
  await assert.rejects(options.queryFn({ signal: new AbortController().signal }), error => error.status === 409 && error.code === "checkout-changed" && !JSON.stringify(error).includes("PRIVATE"));
  assert.equal(browserCalls, 1); assert.equal(h.state.calls.length, 1); assert.equal(options.retry, false);
  const response = await h.POST(new Request("https://store.invalid/api/checkout/quote?locale=en-SA", { method: "POST", body: JSON.stringify(request) }));
  assert.equal(response.headers.get("Cache-Control"), "private, no-store"); assert.deepEqual(await response.json(), { code: "checkout-changed" });
});
test("confirmed inactive-Affiliate Quote conflict preserves safe updated totals and localized review", async () => {
  const evidence = JSON.parse(readFileSync("tests/fixtures/checkout-affiliate-conflicts.json", "utf8"));
  const h = boundaryHarness(false);
  h.state.status = 409;
  h.state.payload = { ...evidence.quoteConflict, errors: { totals: { ...evidence.after, affiliate_commission_base: "PRIVATE" } } };
  const response = await h.POST(new Request("https://store.invalid/api/checkout/quote?locale=en-SA", { method: "POST", body: JSON.stringify(request) }));
  const body = await response.json();
  assert.equal(body.code, "order-total-updated");
  assert.equal(body.totals.total, "144.90");
  assert.equal(body.totals.affiliate_discount, "0.00");
  assert.equal(body.totals.vat.amount, "18.90");
  assert.equal(JSON.stringify(body).includes("PRIVATE"), false);
  const html = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: copy("en"), hasDestination: true, isLoading: false, items: [], locale: "en", quote: null, quoteConflict: true, conflictTotals: body.totals }));
  assert.ok(html.includes(copy("en").changed));
  assert.ok(html.includes("144.90"));
});
test("recoverable Quote 409 makes one fresh read, shows the updated total, and never loops", async () => {
  const evidence = JSON.parse(readFileSync("tests/fixtures/checkout-affiliate-conflicts.json", "utf8"));
  const updated = map(fixture(false));
  updated.totals.total = evidence.after.total;
  updated.totals.amountDue = evidence.after.amount_due;
  const responses = [Response.json({ code: "order-total-updated", totals: evidence.after }, { status: 409 }), Response.json(updated)];
  let calls = 0;
  const load = loader({}, { fetch: async () => { calls++; return responses.shift(); } });
  const options = load("src/features/checkout/api/checkout-query").checkoutQuoteQueryOptions("en-SA", request);
  const quote = await options.queryFn({ signal: new AbortController().signal });
  assert.equal(calls, 2);
  assert.equal(quote.totals.total, "144.90");
  assert.equal(quote.coupon, null);
  assert.equal(quote.recoveredConflict, true);
  const html = renderToStaticMarkup(React.createElement(CheckoutSummary, { copy: copy("en"), hasDestination: true, isLoading: false, items: [], locale: "en", quote }));
  assert.ok(html.includes(copy("en").changed));
  responses.push(Response.json({ code: "order-total-updated", totals: evidence.after }, { status: 409 }), Response.json({ code: "checkout-changed" }, { status: 409 }));
  await assert.rejects(options.queryFn({ signal: new AbortController().signal }));
  assert.equal(calls, 4); // A second conflict is surfaced, never retried again.
});
test("localized Quote 409 with valid totals recovers without English message classification", async () => {
  const evidence = JSON.parse(readFileSync("tests/fixtures/checkout-affiliate-conflicts.json", "utf8"));
  const updated = map(fixture(false));
  updated.totals.total = evidence.after.total;
  updated.totals.amountDue = evidence.after.amount_due;
  const h = boundaryHarness(false);
  h.state.status = 409;
  h.state.payload = { success: false, message: "تم تحديث الإجمالي، يرجى المراجعة", errors: { totals: evidence.after } };
  const first = await h.POST(new Request("https://store.invalid/api/checkout/quote?locale=ar-SA", { method: "POST", body: JSON.stringify(request) }));
  const firstBody = await first.json();
  assert.equal(firstBody.code, "checkout-changed");
  const responses = [Response.json(firstBody, { status: 409 }), Response.json(updated)];
  let calls = 0;
  const load = loader({}, { fetch: async () => { calls++; return responses.shift(); } });
  const quote = await load("src/features/checkout/api/checkout-query").checkoutQuoteQueryOptions("ar-SA", request).queryFn({ signal: new AbortController().signal });
  assert.equal(calls, 2);
  assert.equal(quote.recoveredConflict, true);
  assert.equal(quote.totals.total, evidence.after.total);
  assert.equal(quote.coupon, null);
});
test("returning from Cart/coupon changes refetches; conflict rejects stale data and explicit retry preserves request", async () => {
  const replies = []; const calls = [];
  const load = loader({}, { fetch: async (_url, options) => { calls.push(JSON.parse(options.body)); return replies.shift(); } });
  const { checkoutQuoteQueryOptions } = load("src/features/checkout/api/checkout-query");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const options = checkoutQuoteQueryOptions("en-SA", request);
  replies.push(Response.json(map(fixture()))); await client.fetchQuery(options);
  replies.push(Response.json({ code: "checkout-changed" }, { status: 409 }));
  const observer = new QueryObserver(client, options); const stop = observer.subscribe(() => {});
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(observer.getCurrentResult().isError, true); assert.equal(observer.getCurrentResult().isSuccess, false);
  assert.equal(observer.getCurrentResult().error.status, 409); assert.equal(calls.length, 2);
  replies.push(Response.json(map(fixture(false)))); await observer.refetch();
  assert.equal(observer.getCurrentResult().isSuccess, true); assert.equal(observer.getCurrentResult().data.coupon, null);
  assert.deepEqual(calls, [request, request, request]); stop(); client.clear();
});
test("localized conflict feedback provides the existing retry without rendering stale financial rows", () => {
  for (const locale of ["ar", "en"]) {
    const text = copy(locale); let retries = 0;
    const tree = CheckoutSummary({ copy: text, hasDestination: true, isLoading: false, items: [], locale, quote: null, quoteConflict: true, onRetry: () => { retries++; } });
    const html = renderToStaticMarkup(tree); assert.ok(html.includes(text.changed)); assert.ok(html.includes(text.retry)); assert.ok(!html.includes("662")); assert.match(html, /role="alert"/);
    const find = node => { if (!node || typeof node !== "object") return null; if (node.props?.children === text.retry) return node; return React.Children.toArray(node.props?.children).map(find).find(Boolean); };
    find(tree).props.onClick(); assert.equal(retries, 1);
  }
});

test("Checkout page excludes cached totals during conflict and requotes once per coupon change", async () => {
  let quoteState; let retries = 0; let stateIndex = 0; const invalidations = [];
  const stubs = {
    react: { ...React, useRef: value => ({ current: value }), useMemo: fn => fn(), useEffect: () => {}, useState: value => {
      const index = stateIndex++;
      return [index === 7 ? { kind: "guest", firstName: "Test", lastName: "Customer", phone: "0501234567", email: "synthetic@example.test" } : index === 14 ? 1 : value, () => {}];
    } },
    "next-intl": { useTranslations: () => key => key },
    "@tanstack/react-query": { useQueryClient: () => ({ invalidateQueries: async options => { invalidations.push(options); }, setQueryData: () => {} }), useQuery: options => ({ data: options.initialData }), queryOptions: options => options },
    "@/features/cart/components/cart-coupon": { CartCoupon: "coupon-view" },
    "@/i18n/navigation": { Link: "a", useRouter: () => ({}) },
    "@/features/location/components/browsing-city-provider": { useBrowsingCity: () => ({ isChanging: false }) },
    "@/features/checkout/hooks/use-checkout-quote": { useCheckoutQuote: () => quoteState },
    "@/features/checkout/hooks/use-checkout-place": { useCheckoutPlace: () => ({ isPending: false, isError: false, error: null, reset: () => {} }) },
    "@/features/checkout/components/checkout-summary": { CheckoutSummary: "summary-view" },
    "@/features/checkout/components/checkout-buyer-section": { CheckoutBuyerSection: "buyer-view" },
    "@/features/checkout/components/checkout-destination-section": { CheckoutDestinationSection: "destination-view" },
    "@/features/checkout/components/checkout-gift-wrap": { CheckoutGiftWrap: "gift-view" },
    "@/features/checkout/components/checkout-shipping-section": { CheckoutShippingSection: "shipping-view" },
    "@/features/checkout/components/checkout-loyalty": { CheckoutLoyalty: "loyalty-view" },
    "@/features/checkout/components/checkout-payment-section": { CheckoutPaymentLoading: "loading-view", CheckoutPaymentRead: "payment-view" },
  };
  const load = loader(stubs); const { ApiError } = load("src/lib/api/api-error");
  const { CheckoutPage } = load("src/features/checkout/components/checkout-page");
  const copy = JSON.parse(readFileSync("src/messages/en/common.json", "utf8")).checkoutPage;
  const find = (node, type) => { if (!node || typeof node !== "object") return null; if (node.type === type) return node; return React.Children.toArray(node.props?.children).map(child => find(child, type)).find(Boolean); };
  for (const phase of ["ready", "conflict", "refresh"]) {
    stateIndex = 0;
    quoteState = { data: map(fixture()), isSuccess: phase !== "conflict", isFetching: phase === "refresh", isPending: false, isError: phase === "conflict", error: phase === "conflict" ? new ApiError({ status: 409, code: "checkout-changed", message: "Conflict" }) : null, refetch: () => { retries++; } };
    const tree = CheckoutPage({ addresses: [], addressesUnavailable: false, cartEmpty: false, copy, paymentDiscovery: Promise.resolve({ kind: "unavailable" }), giftWrapConfig: null, initialGift: { isGift: false }, initialCart: { coupon: null, summary: { total: { currency: "SAR" } } }, initialDestination: request.destination, isAuthenticated: false, locale: "en", summaryItems: [] });
    const summary = find(tree, "summary-view"); assert.equal(summary.props.quote, phase === "ready" ? quoteState.data : null); assert.equal(summary.props.quoteConflict, phase === "conflict");
    if (phase === "ready") {
      const coupon = find(tree, "coupon-view");
      assert.equal(coupon.props.coupon, null);
      await coupon.props.onChanged();
      await coupon.props.onChanged();
      assert.equal(invalidations.length, 2);
      assert.ok(invalidations.every(call => call.exact === true && call.queryKey[0] === "checkout"));
    }
    assert.deepEqual(find(tree, "destination-view").props.committedDestination, request.destination);
    const buttons = node => { if (!node || typeof node !== "object") return []; return [...(typeof node.props?.onClick === "function" ? [node] : []), ...React.Children.toArray(node.props?.children).flatMap(buttons)]; };
    const submit = buttons(summary.props.placeAction).find(node => node.props.children === copy.place.submit);
    assert.ok(submit); assert.equal(submit.props.disabled, true); // Discovery has not offered any method.
    if (phase !== "ready") summary.props.onRetry();
  }
  assert.equal(retries, 2);
});
