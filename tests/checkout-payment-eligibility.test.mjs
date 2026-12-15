import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const tick = () => new Promise((resolve) => setImmediate(resolve));
const read = (file) => readFileSync(path.join(root, file), "utf8");

// Execute the actual CheckoutPage render and its Place handler. Only hooks,
// child components and external side effects are substituted; no DOM or network.
function harness({ discovery, selected = "card", locale = "en", fulfillable = true, failure, resultKind = "verification-required", stored = true, navigationThrows = false, beforeReject, backendFixture, guest = false }) {
  const calls = [];
  const states = [];
  const refs = [];
  const mutation = { isError: false, error: null };
  const effects = { cleanup: 0, navigation: [], handoffs: [] };
  const verificationContexts = [];
  let cursor = 0;
  let refCursor = 0;
  const marker = () => null;
  const Button = () => null;
  const CheckoutSummary = () => null;
  const CheckoutShippingSection = () => null;
  const CheckoutPaymentRead = () => null;
  const CheckoutBuyerSection = () => null;
  const CheckoutGiftWrap = () => null;
  const CheckoutDestinationSection = () => null;
  const quote = { fulfillable, location: { inCoverage: true }, shippingOptions: [{ id: 1 }], totals: { total: "2093.00", currency: "SAR", amountDue: "2093.00", loyalty: { pointsUsed: 0, amountApplied: "0.00", usable: 100, disabledReason: null } } };
  const quoteState = { isSuccess: true, isFetching: false, isPending: false };
  const quoteRequests = [];
  let refreshQuote = async () => ({ data: quote, isSuccess: true });
  const queryClient = { cancelQueries: async () => {}, invalidateQueries: async () => {},
    setQueryData: (_key, updater) => { Object.assign(quote, updater(quote)); },
  };
  const stubs = {
    "next-intl": { useTranslations: () => key => JSON.parse(read(`src/messages/${locale}/common.json`)).checkoutPage.loyalty[key] },
    "@/features/checkout/components/checkout-loyalty": { CheckoutLoyalty: marker },
    react: { ...React, useRef: (current) => {
      const index = refCursor++;
      return refs[index] ?? (refs[index] = { current });
    }, useState: (initial) => {
      const index = cursor++;
      if (!(index in states)) states[index] = initial === "card" ? selected : initial;
      return [states[index], (value) => { states[index] = value; }];
    } },
    "@tanstack/react-query": { useQueryClient: () => queryClient },
    "@/components/ui/button": { Button },
    "@/components/ui/error-state": { ErrorState: marker },
    "@/features/cart/api/cart-recommendation-lifecycle": { beginRecommendationTransition: () => ({ ready: Promise.resolve(), finish() {} }) },
    "@/features/cart/api/cart-query": { currentCartQueryKeyRoot: ["cart"], removeCurrentCartQueries() { effects.cleanup += 1; } },
    "@/features/checkout/api/checkout-query": { checkoutQuoteQueryKey: () => ["quote"] },
    "@/features/location/components/browsing-city-provider": { useBrowsingCity: () => ({ isChanging: false }) },
    "@/features/checkout/components/checkout-buyer-section": { CheckoutBuyerSection },
    "@/features/checkout/components/checkout-destination-section": { CheckoutDestinationSection },
    "@/features/checkout/components/checkout-gift-wrap": { CheckoutGiftWrap },
    "@/features/checkout/components/checkout-shipping-section": { CheckoutShippingSection },
    "@/features/checkout/components/checkout-summary": { CheckoutSummary },
    "@/features/checkout/components/checkout-payment-section": { CheckoutPaymentRead, CheckoutPaymentLoading: marker },
    "@/features/checkout/hooks/use-checkout-quote": { useCheckoutQuote: (_locale, request) => { quoteRequests.push(request); return { data: quote, ...quoteState, refetch: () => refreshQuote() }; } },
    "@/features/checkout/hooks/use-checkout-place": { useCheckoutPlace: () => ({
      ...mutation, isPending: false, reset() { mutation.isError = false; mutation.error = null; }, mutateAsync: async (request) => {
        calls.push(request);
        if (failure) {
          let error;
          if (failure === "malformed") {
            try { load("src/features/checkout/api/parse-checkout-place-result").parseCheckoutPlaceResult({ kind: "confirmed" }); }
            catch (caught) { error = caught; }
          } else if (failure.code) {
            const { ApiError } = load("src/lib/api/api-error");
            error = new ApiError({ ...failure, message: failure.message ?? "Synthetic private diagnostic" });
          } else {
            error = new Error("Synthetic private diagnostic");
          }
          mutation.isError = true;
          mutation.error = error;
          beforeReject?.();
          throw error;
        }
        if (backendFixture) {
          const parsed = load("src/features/checkout/api/parse-checkout-place-dto").parseCheckoutPlaceResponse(backendFixture);
          const mapped = load("src/features/checkout/api/checkout-place-mapper").mapCheckoutPlaceResult(parsed, undefined, request);
          return load("src/features/checkout/api/parse-checkout-place-result").parseCheckoutPlaceResult(JSON.parse(JSON.stringify(mapped)));
        }
        return { kind: resultKind, orderNumber: "synthetic-order" };
      },
    }) },
    "@/features/checkout/utils/checkout-handoff": {
      storeCheckoutPaymentHandoff() { effects.handoffs.push("hosted"); return stored; },
      storeCheckoutVerificationHandoff(result, phone) { effects.handoffs.push("otp"); verificationContexts.push({ result, phone }); return stored; },
      storeCheckoutConfirmationHandoff() { effects.handoffs.push("confirmation"); return stored; },
    },
    "@/i18n/navigation": { Link: marker, useRouter: () => ({ push(url) {
      if (navigationThrows) throw new Error("Synthetic navigation failure");
      effects.navigation.push(url);
    } }) },
  };
  const modules = new Map();
  function load(relative) {
    const base = path.join(root, relative);
    const filename = [base, `${base}.ts`, `${base}.tsx`].find((file) => existsSync(file) && statSync(file).isFile());
    assert.ok(filename, relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const loaded = { exports: {} }; modules.set(filename, loaded);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    vm.runInNewContext(code, {
      module: loaded, exports: loaded.exports, URL,
      window: { location: { assign() {
        if (navigationThrows) throw new Error("Synthetic navigation failure");
        effects.navigation.push("hosted");
      } } },
      require: (name) => stubs[name] ?? (name.startsWith("@/") ? load(`src/${name.slice(2)}`) : require(name)),
    }, { filename });
    return loaded.exports;
  }
  function find(element, type) {
    if (!element || typeof element !== "object") return undefined;
    if (element.type === type) return element;
    for (const child of React.Children.toArray(element.props?.children)) {
      const result = find(child, type); if (result) return result;
    }
  }
  const { CheckoutPage } = load("src/features/checkout/components/checkout-page");
  const copy = JSON.parse(read(`src/messages/${locale}/common.json`)).checkoutPage;
  const props = {
    addresses: [], addressesUnavailable: false, cartEmpty: false, copy, giftWrapConfig: null,
    initialGift: { isGift: false }, initialDestination: { kind: "saved-address", addressId: 1, cityId: 1 },
    isAuthenticated: !guest, locale, summaryItems: [], paymentDiscovery: discovery,
  };
  const render = () => { cursor = 0; refCursor = 0; return CheckoutPage(props); };
  let tree = render();
  if (discovery?.codes?.some(code => code !== "bank_transfer")) find(tree, CheckoutPaymentRead).props.onSelectableDiscovery(discovery);
  if (selected === "card" && discovery?.codes?.includes("card")) find(tree, CheckoutPaymentRead).props.onSelect("card", true, "card");
  if (guest) find(tree, CheckoutBuyerSection).props.onCommit({ kind: "guest", name: "Test", email: "test@example.invalid", phone: "0501234567" });
  find(tree, CheckoutShippingSection).props.onSelect(1);
  tree = render();
  const actions = find(tree, CheckoutSummary).props.placeAction;
  return {
    calls, effects, verificationContexts, quote, quoteState, quoteRequests, button: find(actions, Button), actions, copy,
    setRefresh: callback => { refreshQuote = callback; },
    setFailure: next => { failure = next; },
    snapshot: () => {
      const tree = render();
      const actions = find(tree, CheckoutSummary).props.placeAction;
      return { button: find(actions, Button), actions, shipping: find(tree, CheckoutShippingSection), summary: find(tree, CheckoutSummary), gift: find(tree, CheckoutGiftWrap), destination: find(tree, CheckoutDestinationSection) };
    },
    payment: find(tree, CheckoutPaymentRead), render, find, CheckoutPaymentRead,
    refreshDiscovery: (discovery) => { props.paymentDiscovery = discovery; },
    serialize: load("src/features/checkout/api/checkout-place-serializer").serializeCheckoutPlaceRequest,
  };
}

const ready = (codes) => Object.assign(Promise.resolve({ kind: "ready", methods: codes.map((code) => ({ code, label: code, icon: "card" })) }), { codes });

for (const guest of [false, true]) {
  test(`${guest ? "Guest" : "Customer"} points OFF revalidates Affiliate quote before Place and requires explicit review`, async () => {
    const h = harness({ discovery: ready(["card"]), guest });
    // Synthetic quote change, not a captured Affiliate Place response.
    h.quote.totals.affiliateDiscount = "10.00";
    let reads = 0;
    const fresh = { ...h.quote, totals: { ...h.quote.totals, affiliateDiscount: "0.00" } };
    h.setRefresh(async () => { reads++; return { isSuccess: true, data: fresh }; });
    await h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
    assert.equal(reads, 1);
    Object.assign(h.quote, fresh);
    h.setRefresh(async () => { reads++; return { isSuccess: true, data: h.quote }; });
    await h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
    assert.equal(reads, 2);
    assert.equal(h.calls[0].usePoints, 0);
    assert.equal(h.calls[0].expectedTotal, h.quote.totals.total);
  });

  test(`${guest ? "Guest" : "Customer"} failed preflight and input changes cannot place with cached quote`, async () => {
    const h = harness({ discovery: ready(["card"]), guest });
    h.setRefresh(async () => ({ isSuccess: false, data: h.quote }));
    await h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
    let resolve;
    h.setRefresh(() => new Promise(done => { resolve = done; }));
    const placing = h.snapshot().button.props.onClick(); await tick();
    h.snapshot().shipping.props.onSelect(2);
    resolve({ isSuccess: true, data: h.quote }); await placing; await tick();
    assert.equal(h.calls.length, 0);
  });

  test(`${guest ? "Guest" : "Customer"} upstream 409 without financial details locks Place as uncertain`, async () => {
    const h = harness({ discovery: ready(["card"]), guest, failure: { status: 409, code: "checkout-conflict-uncertain" } });
    const destination = h.snapshot().destination.props.committedDestination;
    let reads = 0;
    h.setRefresh(async () => { reads++; return { isSuccess: true, data: h.quote }; });
    await h.snapshot().button.props.onClick(); await tick();
    assert.equal(reads, 1); // Preflight only; a 409 is not proof that Place created no order.
    assert.equal(h.calls.length, 1);
    assert.deepEqual(h.snapshot().destination.props.committedDestination, destination);
    assert.equal(h.snapshot().button.props.disabled, true);
    h.setFailure(null);
    h.setRefresh(async () => ({ isSuccess: false, data: h.quote }));
    await h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
  });
}

for (const code of ["order-total-updated", "self-referral", "checkout-changed"]) {
  test(`${code} refreshes the authoritative quote and requires a new customer click`, async () => {
    const evidence = JSON.parse(read("tests/fixtures/checkout-affiliate-conflicts.json"));
    const h = harness({ discovery: ready(["card"]), failure: { status: 409, code, details: evidence.after, message: code === "checkout-changed" ? "رسالة تضارب من الخادم" : undefined } });
    h.quote.totals.affiliateDiscount = evidence.before.affiliate_discount;
    let reads = 0;
    h.setRefresh(async () => {
      reads++;
      if (reads === 2) Object.assign(h.quote.totals, { total: evidence.after.total, affiliateDiscount: evidence.after.affiliate_discount });
      return { isSuccess: true, data: h.quote };
    });
    await h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
    assert.equal(reads, 2);
    assert.equal(h.quote.totals.affiliateDiscount, "0.00");
    assert.equal(h.effects.cleanup, 1); // Cached Cart is dropped; no coupon DELETE is sent.
    const view = h.snapshot();
    assert.ok(renderToStaticMarkup(view.actions).includes(code === "checkout-changed" ? "رسالة تضارب من الخادم" : code === "self-referral" ? h.copy.place.selfReferral : h.copy.summary.changed));
    assert.equal(view.button.props.disabled, false);
    await view.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 2); // Explicit second click only.
    assert.equal(h.calls[1].expectedTotal, "144.90");
  });
}

for (const guest of [false, true]) for (const method of ["tabby", "tamara"]) {
  test(`${method} selection and exact submission follow availability for ${guest ? "Guest" : "User"}`, async () => {
    const payload = JSON.parse(read(guest ? "tests/fixtures/checkout-guest-otp.json" : "tests/fixtures/checkout-place-tabby.json"));
    payload.data.payment.method = method;
    if (!guest && method === "tamara") payload.meta.payment.payment_url = "https://checkout.tamara.co/pay?session=synthetic";
    const h = harness({ discovery: ready([method]), guest, backendFixture: payload });
    h.payment.props.onSelect(method, false);
    assert.equal(h.find(h.render(), h.CheckoutPaymentRead).props.selectedCode, null);
    h.payment.props.onSelect(method, true, `Backend ${method} plan`);
    assert.equal(h.find(h.render(), h.CheckoutPaymentRead).props.selectedCode, method);
    assert.ok(renderToStaticMarkup(h.snapshot().actions).includes(`Backend ${method} plan`));
    const button = h.snapshot().button;
    await Promise.all([button.props.onClick(), button.props.onClick()]);
    await tick();
    assert.equal(h.calls.length, 1);
    assert.equal(h.serialize(h.calls[0]).payment_method, method);
    assert.deepEqual(h.effects.handoffs, [guest ? "otp" : "hosted"]);
    if (guest) assert.equal(h.verificationContexts[0].result.paymentMethod, method);
  });
}

test("replacement discovery invalidates selected Tabby without calculating eligibility from totals", () => {
  const h = harness({ discovery: ready(["tabby"]) });
  h.payment.props.onSelect("tabby", true);
  h.refreshDiscovery(ready([]));
  assert.equal(h.snapshot().button.props.disabled, true);
  assert.equal(h.find(h.render(), h.CheckoutPaymentRead).props.selectedCode, null);
});

test("missing-email feedback preserves Tabby selection and checkout state without unlocking Place", async () => {
  const h = harness({ discovery: ready(["tabby"]), failure: { status: 422, code: "checkout-email-required" } });
  h.payment.props.onSelect("tabby", true);
  await h.snapshot().button.props.onClick(); await tick();
  await tick();
  const view = h.snapshot();
  assert.ok(renderToStaticMarkup(view.actions).includes(h.copy.place.emailRequired));
  assert.equal(h.find(h.render(), h.CheckoutPaymentRead).props.selectedCode, "tabby");
  assert.equal(h.effects.cleanup, 0);
  assert.equal(view.button.props.disabled, true);
  await view.button.props.onClick();
  assert.equal(h.calls.length, 1);
});

test("Loyalty ON with no applied points and mismatched OFF quote stay blocked", async () => {
  const h = harness({ discovery: ready(["card"]) });
  h.snapshot().summary.props.loyaltyCard.props.onChange(true);
  let view = h.snapshot();
  assert.equal(h.quoteRequests.at(-1).usePoints, 1);
  assert.equal(view.button.props.disabled, true);
  view.button.props.onClick(); await tick();
  assert.equal(h.calls.length, 0);
  view.shipping.props.onSelect(1);
  h.snapshot();
  assert.equal(h.quoteRequests.at(-1).usePoints, 1);
  h.snapshot().summary.props.loyaltyCard.props.onChange(false);
  h.quoteState.isFetching = true;
  view = h.snapshot();
  assert.equal(h.quoteRequests.at(-1).usePoints, 0);
  assert.equal(view.button.props.disabled, true);
  h.quoteState.isFetching = false;
  h.quoteState.isSuccess = false;
  assert.equal(h.snapshot().button.props.disabled, true);
  h.quoteState.isSuccess = true;
  h.quote.totals.loyalty.pointsUsed = 100;
  assert.equal(h.snapshot().button.props.disabled, true);
  h.quote.totals.loyalty.pointsUsed = 0;
  view = h.snapshot();
  assert.equal(view.button.props.disabled, false);
  view.button.props.onClick(); await tick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].usePoints, 0);
  assert.equal(h.serialize(h.calls[0]).use_points, "0");
});

function enablePoints(h) {
  h.snapshot().summary.props.loyaltyCard.props.onChange(true);
  h.quote.totals.amountDue = "2088.00";
  h.quote.totals.loyalty.pointsUsed = 100;
  h.quote.totals.loyalty.amountApplied = "5.00";
}

test("funded ON rechecks Quote and submits matching intent once through hosted Tap", async () => {
  const backendFixture = JSON.parse(read("tests/fixtures/checkout-place-hosted.json"));
  backendFixture.data.payment.method = "tap";
  backendFixture.data.loyalty = JSON.parse(read("src/docs/reference/loyalty/fixtures/order-created-selected-fields.json")).data.loyalty;
  const h = harness({ discovery: ready(["tap"]), backendFixture });
  h.payment.props.onSelect("tap");
  enablePoints(h);
  let reads = 0;
  h.setRefresh(async () => { reads++; return { isSuccess: true, data: h.quote }; });
  const button = h.snapshot().button;
  assert.equal(button.props.disabled, false);
  button.props.onClick(); button.props.onClick(); await tick();
  assert.equal(reads, 1);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].usePoints, 1);
  assert.equal(h.serialize(h.calls[0]).use_points, "1");
  assert.deepEqual(h.effects.navigation, ["hosted"]);
});

test("zero due, failed refresh and changed financial quote never submit", async () => {
  for (const mode of ["zero", "failure", "changed"]) {
    const h = harness({ discovery: ready(["card"]) });
    enablePoints(h);
    if (mode === "zero") h.quote.totals.amountDue = "0.00";
    h.setRefresh(async () => mode === "failure" ? { isSuccess: false } : {
      isSuccess: true, data: { ...h.quote, totals: { ...h.quote.totals, amountDue: "2087.00" } },
    });
    h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
  }
});

test("input edits during points preflight abort Place without an ambiguous attempt lock", async () => {
  for (const change of [
    h => h.snapshot().destination.props.onCommit({ kind: "saved-address", addressId: 2, cityId: 2 }),
    h => h.snapshot().shipping.props.onSelect(2),
    h => h.snapshot().gift.props.onPendingChange(true),
    h => h.snapshot().gift.props.onMessageDirtyChange(true),
    h => h.payment.props.onSelect("tap"),
  ]) {
    const h = harness({ discovery: ready(["card", "tap"]) });
    enablePoints(h);
    let resolve;
    h.setRefresh(() => new Promise(done => { resolve = done; }));
    h.snapshot().button.props.onClick(); await tick();
    change(h);
    resolve({ isSuccess: true, data: h.quote }); await tick();
    assert.equal(h.calls.length, 0);
  }
});

test("upstream 409 with totals still preserves uncertain outcome and prevents duplicate Place", async () => {
  const totals = JSON.parse(read("src/docs/reference/loyalty/fixtures/quote-place-409-selected-fields.json")).errors.totals;
  const h = harness({ discovery: ready(["card"]), failure: { status: 409, code: "checkout-conflict-uncertain", details: totals } });
  enablePoints(h);
  h.snapshot().button.props.onClick(); await tick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.quote.totals.total, "2093.00");
  assert.equal(h.quote.totals.amountDue, "2088.00");
  assert.equal(h.snapshot().button.props.disabled, true);
  h.setFailure(null);
  h.snapshot().button.props.onClick(); await tick();
  assert.equal(h.calls.length, 1);
});

test("late gift refresh cannot reset shipping for a newly committed address", async () => {
  const h = harness({ discovery: ready(["card"]) });
  let resolve;
  h.setRefresh(() => new Promise(done => { resolve = done; }));
  const refresh = h.snapshot().gift.props.onPersisted({ isGift: false, giftWrap: true }, true);
  h.snapshot().destination.props.onCommit({ kind: "saved-address", addressId: 2, cityId: 2 });
  h.snapshot().shipping.props.onSelect(2);
  resolve({ isSuccess: true, data: { shippingOptions: [] } });
  await refresh;
  h.snapshot();
  assert.equal(h.quoteRequests.at(-1).shippingMethodId, 2);
  assert.equal(h.quoteRequests.at(-1).destination.addressId, 2);
});

test("Guest Checkout has no Loyalty card and always quotes with points OFF", () => {
  const h = harness({ discovery: ready(["card"]), guest: true });
  assert.equal(h.snapshot().summary.props.loyaltyCard, null);
  assert.equal(h.quoteRequests.at(-1).usePoints, 0);
});

for (const locale of ["ar", "en"]) {
  for (const method of ["card", "apple_pay", "tap"]) {
    test(`${locale} Guest ${method}: real Place parser to browser action stores phone and navigates to OTP once`, async () => {
      const backendFixture = JSON.parse(read("tests/fixtures/checkout-guest-otp.json"));
      backendFixture.data.payment.method = method;
      const h = harness({ locale, guest: true, discovery: ready([method]), backendFixture });
      h.payment.props.onSelect(method);
      const button = h.snapshot().button;
      assert.equal(button.props.disabled, false);
      button.props.onClick(); button.props.onClick(); await tick();
      assert.equal(h.calls.length, 1);
      assert.equal(h.serialize(h.calls[0]).payment_method, method);
      assert.deepEqual(h.effects.navigation, ["/orders/RF-SYNTHETIC-GUEST/verify"]);
      assert.deepEqual(h.effects.handoffs, ["otp"]);
      assert.equal(h.verificationContexts[0].phone, "0501234567");
      h.snapshot().button.props.onClick(); await tick();
      assert.equal(h.calls.length, 1);
    });
  }
}

for (const method of ["card", "apple_pay", "tap"]) {
  test(`actual Checkout handler: ${method} hosted response keeps identity and cart, navigates once`, async () => {
    const backendFixture = JSON.parse(read("tests/fixtures/checkout-place-hosted.json"));
    backendFixture.data.payment.method = method;
    const h = harness({ discovery: ready([method]), backendFixture });
    h.payment.props.onSelect(method);
    const button = h.snapshot().button;
    assert.equal(button.props.disabled, false);
    button.props.onClick(); button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
    assert.equal(h.serialize(h.calls[0]).payment_method, method);
    assert.deepEqual(h.effects.navigation, ["hosted"]);
    assert.deepEqual(h.effects.handoffs, ["hosted"]);
    assert.equal(h.effects.cleanup, 0);
    assert.ok(renderToStaticMarkup(h.snapshot().actions).includes(backendFixture.data.order_number));
    h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
  });
}

for (const options of [{ stored: false }, { navigationThrows: true }]) {
  test(`hosted Place storage/navigation failure keeps created identity and locks replay: ${JSON.stringify(options)}`, async () => {
    const backendFixture = JSON.parse(read("tests/fixtures/checkout-place-hosted.json"));
    const h = harness({ discovery: ready(["card"]), backendFixture, ...options });
    h.button.props.onClick(); await tick();
    assert.equal(h.snapshot().button.props.disabled, true);
    assert.ok(renderToStaticMarkup(h.snapshot().actions).includes(backendFixture.data.order_number));
    assert.equal(h.effects.cleanup, 0);
    h.snapshot().button.props.onClick(); h.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
  });
}

test("an additional selection is invalidated by a new discovery Promise; Card also requires fresh discovery", () => {
  const h = harness({ discovery: ready(["card", "tap"]) });
  h.payment.props.onSelect("tap");
  assert.equal(h.snapshot().button.props.disabled, false);
  h.refreshDiscovery(ready(["card"]));
  assert.equal(h.snapshot().button.props.disabled, true);
  // An old streamed child's callback cannot authorize the refreshed selection.
  h.payment.props.onSelect("tap");
  assert.equal(h.snapshot().button.props.disabled, true);
  h.payment.props.onSelect("card");
  assert.equal(h.snapshot().button.props.disabled, true);
});

for (const locale of ["ar", "en"]) {
  test(`${locale}: runtime pending Card fixture navigates Guest to OTP once and preserves the submission lock`, async () => {
    const payload = JSON.parse(read("tests/fixtures/checkout-payment-otp-card.json"));
    const h = harness({ locale, discovery: ready(["card"]), backendFixture: payload, guest: true });
    assert.equal(h.button.props.disabled, false);
    h.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
    assert.deepEqual(h.effects.navigation, [`/orders/${payload.data.order_number}/verify`]);
    assert.deepEqual(h.effects.handoffs, ["otp"]);
    assert.equal(h.verificationContexts[0].result.orderNumber, payload.data.order_number);
    assert.equal(h.verificationContexts[0].phone, "0501234567");
    assert.equal(h.effects.cleanup, 1);
    assert.equal(h.snapshot().button.props.disabled, true);
    h.button.props.onClick(); h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
  });
}
const cases = [
  ["card discovered", () => ready(["card"])],
  ["Tap without card", () => ready(["tap"])],
  ["empty discovery", () => ready([])],
  ["failed discovery", () => Promise.resolve({ kind: "unavailable" })],
  ["unknown methods only", () => ready(["future"])],
  ["discovery still loading", () => new Promise(() => {})],
];

test("Promise refresh/remount preserve method policy; refresh cannot unlock a placed order", async () => {
  for (const selected of ["card", "tap", "apple_pay", "bank_transfer"]) {
    const h = harness({ discovery: ready(["card"]), selected });
    for (const discovery of [new Promise(() => {}), ready([]), Promise.resolve({ kind: "unavailable" }), ready(["card"])]) {
      h.refreshDiscovery(discovery);
      assert.equal(h.snapshot().button.props.disabled, true);
      const remounted = harness({ discovery, selected });
      assert.equal(remounted.button.props.disabled, !discovery.codes?.includes("card") || selected !== "card");
    }
    h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
    h.refreshDiscovery(ready(["card"]));
    h.snapshot().button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
  }
});

for (const [name, discovery] of cases) {
  test(`discovery policy: ${name} permits Card only when advertised`, async () => {
    const h = harness({ discovery: discovery() });
    const offered = name === "card discovered";
    assert.equal(h.button.props.disabled, !offered);
    const needsChoice = name === "Tap without card" || name === "unknown methods only";
    assert.equal(h.button.props["aria-describedby"], offered ? "checkout-submitted-payment" : needsChoice ? "checkout-payment-hint" : undefined);
    assert.equal(renderToStaticMarkup(h.actions).includes(h.copy.payment.chooseMethod), needsChoice);
    assert.equal(renderToStaticMarkup(h.actions).includes(h.copy.payment.submissionNotice.replace("{method}", "card")), offered);
    h.button.props.onClick();
    await tick();
    assert.equal(h.calls.length, offered ? 1 : 0);
    if (offered) { assert.equal(h.serialize(h.calls[0]).payment_method, "card"); assert.equal(h.calls[0].paymentMethod, "card"); }
  });

  test(`actual Place guard: mismatched Tap selection cannot submit with ${name}`, async () => {
    const h = harness({ discovery: discovery(), selected: "tap" });
    assert.equal(h.button.props.disabled, true);
    // Deliberately invoke the disabled button's handler to exercise the guard.
    h.button.props.onClick();
    await tick();
    assert.equal(h.calls.length, 0);
  });
}

for (const locale of ["ar", "en"]) {
  test(`${locale} keeps payment incomplete without a premature summary error on discovery failure`, async () => {
    const h = harness({ locale, discovery: Promise.resolve({ kind: "unavailable" }), selected: "apple_pay" });
    const html = renderToStaticMarkup(h.actions);
    assert.equal(html.includes(h.copy.payment.submissionNotice.replace("{method}", h.copy.payment.selectionUnavailable)), false);
    assert.equal(html.includes(h.copy.payment.selectionUnavailable), false);
    assert.equal(h.button.props.disabled, true);
    h.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
  });
}

test("Guest selection can choose an advertised Tap method", () => {
  const h = harness({ discovery: ready(["card", "tap"]), guest: true });
  h.payment.props.onSelect("tap");
  assert.equal(h.find(h.render(), h.CheckoutPaymentRead).props.selectedCode, "tap");
});

for (const selected of ["bank_transfer", "future", null]) {
  test(`actual Place guard rejects unsupported or missing selection: ${selected}`, async () => {
    const h = harness({ discovery: ready(["card"]), selected });
    assert.equal(h.button.props.disabled, true);
    h.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 0);
  });
}

test("payment compatibility does not bypass the existing fulfillment guard", async () => {
  const h = harness({ discovery: ready(["card"]), fulfillable: false });
  assert.equal(h.button.props.disabled, true);
  h.button.props.onClick(); await tick();
  assert.equal(h.calls.length, 0);
});

for (const failure of [true, { status: 503, code: "service-unavailable" }, { status: 422, code: "unavailable-lines" }, { status: 401, code: "unauthorized" }]) {
  test(`uncertain outcome locks the actual Place handler across rerenders and edits: ${JSON.stringify(failure)}`, async () => {
    const h = harness({ discovery: ready(["card"]), failure });
    h.button.props.onClick();
    h.button.props.onClick();
    await tick();
    assert.equal(h.calls.length, 1);
    assert.equal(h.effects.cleanup, 0);
    assert.equal(h.effects.navigation.length, 0);
    const next = h.snapshot();
    assert.equal(next.button.props.disabled, true);
    assert.ok(renderToStaticMarkup(next.actions).includes(h.copy.place.outcomeUnknown));
    next.shipping.props.onSelect(1); // Existing mutation.reset must not clear the lock.
    h.snapshot().button.props.onClick();
    h.button.props.onClick(); // A stale closure must also remain blocked.
    await tick();
    assert.equal(h.calls.length, 1);
  });
}

test("proven local pre-Place rejection permits a deliberate corrected attempt, never an automatic retry", async () => {
  const h = harness({ discovery: ready(["card"]), failure: { status: 409, code: "identity-mismatch" } });
  h.button.props.onClick(); await tick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.snapshot().button.props.disabled, false);
  h.snapshot().button.props.onClick(); await tick();
  assert.equal(h.calls.length, 2);
  assert.equal(h.effects.cleanup, 0);
});

for (const resultKind of ["verification-required", "confirmed"]) {
  test(`${resultKind} preserves existing cleanup/navigation and cannot submit again`, async () => {
    const h = harness({ discovery: ready(["card"]), resultKind });
    h.button.props.onClick(); await tick();
    assert.equal(h.effects.cleanup, 1);
    assert.equal(h.effects.handoffs.join(), resultKind === "confirmed" ? "confirmation" : "otp");
    assert.equal(h.effects.navigation[0], `/orders/synthetic-order/${resultKind === "confirmed" ? "confirmation" : "verify"}`);
    h.snapshot().button.props.onClick(); h.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
  });
}

for (const options of [{ stored: false }, { navigationThrows: true }]) {
  test(`accepted order remains locked when handoff/navigation fails: ${JSON.stringify(options)}`, async () => {
    const h = harness({ discovery: ready(["card"]), resultKind: "confirmed", ...options });
    h.button.props.onClick(); await tick();
    const next = h.snapshot();
    assert.equal(next.button.props.disabled, true);
    const html = renderToStaticMarkup(next.actions);
    assert.ok(html.includes(h.copy.place.orderCreated));
    assert.ok(html.includes("synthetic-order"));
    assert.equal(h.effects.navigation.length, 0);
    next.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
  });
}

test("an unexpected pending browser branch cannot clean up, persist a handoff or navigate", async () => {
  const h = harness({ discovery: ready(["card"]), resultKind: "hosted-payment-pending" });
  h.button.props.onClick(); await tick();
  assert.equal(h.effects.cleanup, 0);
  assert.equal(h.effects.handoffs.length, 0);
  assert.equal(h.effects.navigation.length, 0);
  h.snapshot().button.props.onClick(); await tick();
  assert.equal(h.calls.length, 1);
});

for (const locale of ["ar", "en"]) {
  for (const failure of [true, "malformed", { status: 422, code: "checkout-rejected" }, { status: 422, code: "unavailable-lines" }]) {
    test(`${locale}: uncertain ${JSON.stringify(failure)} never renders retry guidance, including before the handler catch`, async () => {
      let intermediate;
      const h = harness({ locale, discovery: ready(["card"]), failure, beforeReject() {
        intermediate = h.snapshot();
      } });
      h.button.props.onClick(); await tick();
      for (const snapshot of [intermediate, h.snapshot()]) {
        assert.ok(snapshot);
        const html = renderToStaticMarkup(snapshot.actions);
        assert.ok(html.includes(h.copy.place.outcomeUnknown));
        assert.ok(!html.includes(h.copy.place.error));
        assert.ok(!html.includes(h.copy.place.checkoutChanged));
        assert.ok(!html.includes("Synthetic private diagnostic"));
        assert.equal(snapshot.button.props.disabled, true);
        snapshot.button.props.onClick();
      }
      await tick();
      assert.equal(h.calls.length, 1);
    });
  }

  for (const code of ["invalid-input", "invalid-locale", "cart-session-unavailable", "identity-mismatch"]) {
    test(`${locale}: definitive ${code} renders retry feedback and permits only deliberate resubmission`, async () => {
      const h = harness({ locale, discovery: ready(["card"]), failure: { status: code.startsWith("invalid-") ? 400 : 409, code } });
      h.button.props.onClick(); await tick();
      const next = h.snapshot();
      const html = renderToStaticMarkup(next.actions);
      assert.ok(html.includes(h.copy.place.error));
      assert.ok(!html.includes(h.copy.place.outcomeUnknown));
      assert.ok(!html.includes("Synthetic private diagnostic"));
      assert.equal(next.button.props.disabled, false);
      assert.equal(h.calls.length, 1);
      next.button.props.onClick(); await tick();
      assert.equal(h.calls.length, 2);
    });
  }

  for (const resultKind of ["confirmed", "verification-required"]) {
    for (const options of [{ stored: false }, { navigationThrows: true }]) {
      test(`${locale}: ${resultKind} ${JSON.stringify(options)} keeps the order reference and blocks retry`, async () => {
        const h = harness({ locale, discovery: ready(["card"]), resultKind, ...options });
        h.button.props.onClick(); await tick();
        const next = h.snapshot();
        const html = renderToStaticMarkup(next.actions);
        assert.ok(html.includes(h.copy.place.orderCreated));
        assert.ok(html.includes("<bdi>synthetic-order</bdi>"));
        assert.match(html, /role="status"/);
        assert.ok(!html.includes(h.copy.place.error));
        assert.ok(!html.includes(h.copy.place.outcomeUnknown));
        assert.equal(next.button.props.disabled, true);
        next.button.props.onClick(); h.button.props.onClick(); await tick();
        assert.equal(h.calls.length, 1);
        assert.equal(h.effects.navigation.length, 0);
      });
    }
  }

  test(`${locale}: unexpected pending result shows uncertainty without promising payment recovery`, async () => {
    const h = harness({ locale, discovery: ready(["card"]), resultKind: "hosted-payment-pending" });
    h.button.props.onClick(); await tick();
    const next = h.snapshot();
    assert.ok(renderToStaticMarkup(next.actions).includes(h.copy.place.outcomeUnknown));
    assert.equal(next.button.props.disabled, true);
    next.button.props.onClick(); await tick();
    assert.equal(h.calls.length, 1);
    assert.deepEqual(h.effects, { cleanup: 0, navigation: [], handoffs: [] });
  });
}
