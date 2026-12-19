import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup, renderToPipeableStream } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const source = (name) => readFileSync(path.join(root, name), "utf8");
const copy = (locale) => JSON.parse(source(`src/messages/${locale}/common.json`)).checkoutPage.payment;
const methods = ["tap", "card", "future", "bank_transfer", "apple_pay"].map((code) => ({ code, label: "<script>untrusted-label</script>", icon: "untrusted-icon" }));

function harness() {
  const state = { identity: { kind: "guest", token: "synthetic-private" }, methods, calls: [], error: null };
  const modules = new Map();
  function load(relative) {
    const base = path.join(root, relative);
    const filename = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find((file) => existsSync(file) && statSync(file).isFile());
    assert.ok(filename, relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const loaded = { exports: {} }; modules.set(filename, loaded);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    vm.runInNewContext(code, {
      module: loaded, exports: loaded.exports,
      require: (name) => {
        if (name === "next-intl") return { useLocale: () => "en-SA" };
        if (name === "server-only") return {};
        if (name === "@/features/cart/server/cart-auth-context") return { resolveCartTransportIdentity: async () => state.identity };
        if (name === "@/features/checkout/api/checkout-api.server") return { getCheckoutPaymentMethods: async (identity, locale) => {
          state.calls.push({ identity, locale });
          if (state.error) throw state.error;
          return state.methods;
        } };
        if (name.startsWith("@/")) return load(`src/${name.slice(2)}`);
        if (name.startsWith(".")) return load(path.relative(root, path.resolve(path.dirname(filename), name)));
        return require(name);
      },
    }, { filename });
    return loaded.exports;
  }
  return { load, state };
}
const h = harness();
const { CheckoutPaymentSection, CheckoutPaymentLoading, CheckoutPaymentRead } = h.load("src/features/checkout/components/checkout-payment-section");
const { canSelectCheckoutPayment, isCheckoutPaymentCode } = h.load("src/features/checkout/utils/checkout-payment-presentation");
const props = (locale = "en") => ({ copy: copy(locale), step: "4", selectedCode: "card", onSelect: () => {} });
const render = (discovery, locale = "en", selectedCode = "card") => renderToStaticMarkup(React.createElement(CheckoutPaymentSection, { ...props(locale), selectedCode, discovery }));

test("Tabby follows backend availability, renders its plain-text label, and never invents installment money", () => {
  for (const available of [true, false, undefined]) {
    const html = render({ kind: "ready", methods: [{ code: "tabby", label: "Backend Tabby", icon: "tabby", bnpl: available === undefined ? null : { available, reason: null, instalments: 4, instalment_amount: null } }] }, "en", "tabby");
    assert.ok(html.includes("Backend Tabby"));
    const radio = html.match(/<input[^>]+>/)[0];
    assert.equal(radio.includes("disabled="), available !== true);
    assert.equal(radio.includes("checked="), available === true);
    assert.ok(!html.includes("SAR"));
  }
  assert.ok(!render({ kind: "ready", methods: [] }).includes('value="tabby"'));
});

test("COD without documented label/icon stays disabled and shows the backend maximum message", () => {
  for (const locale of ["ar", "en"]) {
    const message = locale === "ar" ? "الدفع عند الاستلام غير متاح لهذا المبلغ" : "COD unavailable for this amount";
    const html = render({ kind: "ready", methods: [{ code: "cod", cod: {
      available: false, reason: "amount_exceeds_max", message, fee: "10.00", max_order_amount: "1000.00",
    } }] }, locale, "cod");
    assert.ok(html.includes(copy(locale).methods.cod.label));
    assert.ok(html.includes(message));
    assert.match(html, /<input[^>]*disabled=""/);
    assert.doesNotMatch(html, /checked=""/);
  }
});

test("Tamara reuses BNPL metadata and an advertised future method needs no UI allowlist", () => {
  const bnpl = { available: true, reason: null, min_amount: "1.00", max_amount: "5000.00", instalments: 4, instalment_amount: null };
  const html = render({ kind: "ready", methods: [
    { code: "tamara", label: "Tamara", icon: "tamara", bnpl },
    { code: "future_provider", label: "Future provider", icon: "unknown" },
  ] }, "en", "tamara");
  assert.ok(html.includes("Tamara"));
  assert.ok(html.includes(copy("en").bnplInstallments.replace("{count}", "4")));
  assert.ok(html.includes('value="future_provider"'));
  assert.equal(html.includes("undefined"), false);
  const unavailable = render({ kind: "ready", methods: [{ code: "tamara", label: "Tamara", icon: "tamara", bnpl: { ...bnpl, available: false, reason: "Unavailable for this order" } }] }, "en", "tamara");
  assert.ok(unavailable.includes("Unavailable for this order"));
  assert.match(unavailable, /disabled=""/);
});

test("advertised methods retain backend order and labels render as escaped text", () => {
  const html = render({ kind: "ready", methods });
  assert.ok(html.indexOf('value="tap"') < html.indexOf('value="card"'));
  assert.ok(html.indexOf('value="card"') < html.indexOf('value="apple_pay"'));
  assert.equal(html.includes('value="bank_transfer"'), false);
  assert.equal(html.includes('value="future"'), true);
  assert.equal(html.includes("<script>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
});

for (const locale of ["ar", "en"]) {
  test(`${locale} has localized advertised methods and native accessible radios`, () => {
    const html = render({ kind: "ready", methods }, locale);
    assert.ok(html.includes(copy(locale).title));
    assert.ok(html.includes(copy(locale).notice));
    assert.ok(html.includes("&lt;script&gt;untrusted-label&lt;/script&gt;"));
    assert.match(html, /<fieldset aria-describedby=/);
    assert.match(html, /<legend class="sr-only">/);
    const radios = html.match(/<input[^>]+>/g);
    assert.equal(radios.length, 4);
    assert.equal(new Set(radios.map((input) => input.match(/name="([^"]+)"/)[1])).size, 1);
    for (const radio of radios) {
      assert.match(radio, /type="radio"/);
      assert.match(radio, /aria-describedby=/);
      if (radio.includes('value="card"')) {
        assert.match(radio, /checked=""/);
        assert.doesNotMatch(radio, /disabled=/);
      } else {
        assert.doesNotMatch(radio, /disabled=/);
        assert.doesNotMatch(radio, /checked=/);
      }
    }
    assert.match(html, /focus-within:ring-2/);
    assert.doesNotMatch(html, /tabindex="-1"/);
  });
}

test("all methods require advertisement and bank transfer stays hidden", () => {
  assert.equal(canSelectCheckoutPayment("card"), false);
  for (const code of ["tap", "apple_pay", "bank_transfer", "future"]) assert.equal(canSelectCheckoutPayment(code), false);
  for (const code of ["tap", "apple_pay"]) assert.equal(canSelectCheckoutPayment(code, true), true);
  assert.equal(canSelectCheckoutPayment("card", true), true);
  assert.equal(canSelectCheckoutPayment("future", true), true);
  assert.equal(canSelectCheckoutPayment("bank_transfer", true), false);
  assert.equal(isCheckoutPaymentCode("future"), true);
  const html = render({ kind: "ready", methods }, "en", "tap");
  assert.match(html, /<input[^>]*checked=""[^>]*value="tap"|<input[^>]*value="tap"[^>]*checked=""/);
  const withoutCard = render({ kind: "ready", methods: methods.filter((method) => method.code !== "card") });
  assert.doesNotMatch(withoutCard, /checked=/);
});

test("loading, failure and empty states remain local and explicit", () => {
  const loading = renderToStaticMarkup(React.createElement(CheckoutPaymentLoading, props()));
  assert.match(loading, /role="status"/);
  assert.match(loading, /aria-busy="true"/);
  assert.ok(loading.includes(copy("en").loading));
  assert.ok(render({ kind: "unavailable" }).includes(copy("en").unavailable));
  const html = render({ kind: "ready", methods: [] });
  assert.ok(html.includes(copy("en").empty));
  assert.doesNotMatch(html, /type="radio"/);
});

test("payment selection feedback appears only for an unavailable prior selection", () => {
  const base = { ...props("en"), selectedCode: null };
  const ready = { kind: "ready", methods: [{ code: "card", label: "Card", icon: "card" }] };
  const initial = renderToStaticMarkup(React.createElement(CheckoutPaymentSection, { ...base, discovery: ready }));
  assert.equal(initial.includes(copy("en").selectionUnavailable), false);
  const stale = renderToStaticMarkup(React.createElement(CheckoutPaymentSection, { ...base, discovery: ready, selectionInvalid: true }));
  assert.equal(stale.split(copy("en").selectionUnavailable).length - 1, 1);
  assert.match(stale, /role="alert"/);
  const failed = renderToStaticMarkup(React.createElement(CheckoutPaymentSection, { ...base, discovery: { kind: "unavailable" }, selectionInvalid: true }));
  assert.ok(failed.includes(copy("en").unavailable));
  assert.equal(failed.includes(copy("en").selectionUnavailable), false);
});

test("current server identity is used afresh for Guest and authenticated discovery without serializing credentials", async () => {
  const server = harness();
  const { readCurrentCheckoutPaymentMethods } = server.load("src/features/checkout/server/checkout-boundary");
  for (const identity of [{ kind: "guest", token: "synthetic-private" }, { kind: "authenticated", bearerToken: "synthetic-private" }]) {
    server.state.identity = identity;
    const result = await readCurrentCheckoutPaymentMethods("ar");
    assert.equal(result.kind, "ready");
    assert.equal(server.state.calls.at(-1).identity.kind, identity.kind);
    assert.equal(server.state.calls.at(-1).locale, "ar");
    assert.equal(JSON.stringify(result).includes("synthetic-private"), false);
  }
  server.state.identity = { kind: "guest", token: null };
  const count = server.state.calls.length;
  assert.equal((await readCurrentCheckoutPaymentMethods("en")).kind, "unavailable");
  assert.equal(server.state.calls.length, count);
});

test("discovery failure (including parser failure) and empty results do not reject the streamed promise", async () => {
  const server = harness();
  const { readCurrentCheckoutPaymentMethods } = server.load("src/features/checkout/server/checkout-boundary");
  server.state.error = new Error("private backend diagnostic");
  assert.equal(JSON.stringify(await readCurrentCheckoutPaymentMethods("en")), '{"kind":"unavailable"}');
  server.state.error = null; server.state.methods = [];
  const empty = await readCurrentCheckoutPaymentMethods("en");
  assert.equal(empty.kind, "ready");
  assert.equal(empty.methods.length, 0);
});

test("real React Suspense streams unrelated checkout content and loading before discovery resolves", async () => {
  let resolve;
  const discovery = new Promise((done) => { resolve = done; });
  const output = new PassThrough();
  let html = "";
  output.on("data", (chunk) => { html += chunk.toString(); });
  const finished = new Promise((done, reject) => { output.on("end", done); output.on("error", reject); });
  const shell = new Promise((done, reject) => {
    const stream = renderToPipeableStream(React.createElement("main", null,
      React.createElement("h1", null, "Checkout content"),
      React.createElement(React.Suspense, { fallback: React.createElement(CheckoutPaymentLoading, props()) },
        React.createElement(CheckoutPaymentRead, { ...props(), discovery }))), {
      onShellReady() { stream.pipe(output); done(); }, onError: reject,
    });
  });
  await shell;
  assert.ok(html.includes("Checkout content"));
  assert.ok(html.includes(copy("en").loading));
  resolve({ kind: "unavailable" });
  await finished;
  assert.ok(html.includes(copy("en").unavailable));
});

test("submission checks discovery consistency and rejects bank transfer", () => {
  const page = source("src/features/checkout/components/checkout-page.tsx");
  const place = page.slice(page.indexOf("const placeRequest:"), page.indexOf("  return (", page.indexOf("const placeRequest:")));
  assert.match(place, /canSubmitCheckoutPayment\(selectedPaymentCode, selectedPaymentDiscovery\?\.source === paymentDiscovery/);
  assert.match(place, /const placeReady = otherPlaceRequirementsMet && paymentReady/);
  assert.match(place, /const needsPaymentChoice = otherPlaceRequirementsMet && selectedPaymentDiscovery === null/);
  assert.match(page, /if \(canSelectCheckoutPayment\(code, true, available\)\)/);
  const { serializeCheckoutPlaceRequest } = h.load("src/features/checkout/api/checkout-place-serializer");
  const { parseCheckoutPlaceRequest } = h.load("src/features/checkout/server/parse-checkout-place-request");
  const request = { destination: { kind: "saved-address", addressId: 1, cityId: 1 }, shippingMethodId: 1, expectedTotal: "100.00", buyer: { kind: "authenticated" } };
  assert.equal(serializeCheckoutPlaceRequest(request).payment_method, "card");
  assert.equal(parseCheckoutPlaceRequest({ ...request, paymentMethod: "tap" }).paymentMethod, "tap");
  assert.equal(parseCheckoutPlaceRequest({ ...request, paymentMethod: "bank_transfer" }), null);
  const route = source("src/app/[locale]/(storefront)/checkout/page.tsx");
  assert.match(route, /const paymentDiscovery = readCurrentCheckoutPaymentMethods\(locale\)/);
  assert.doesNotMatch(route, /await readCurrentCheckoutPaymentMethods/);
  assert.match(page, /<Suspense fallback={<CheckoutPaymentLoading/);
  assert.match(page, /dir={locale.startsWith\("ar"\) \? "rtl" : "ltr"}/);
});
