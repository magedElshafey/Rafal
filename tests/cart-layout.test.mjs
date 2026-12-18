import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);
const vatModule = { exports: {} };
vm.runInThisContext(`(function(module,exports){${ts.transpileModule(readFileSync(new URL("../src/lib/vat-presentation.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText}\n})`)(vatModule, vatModule.exports);
const money = { amount: "115", currency: "SAR" };
const zero = { ...money, amount: "0" };
const cart = {
  lines: [{ id: "1", quantity: 1, product: { slug: "product", name: "Product" },
    variant: { sku: "sku", attributes: {} }, availability: { cityId: 1, inStock: true, available: 5 },
    stock: { status: "ok" }, lineTotal: money, unitPrice: money }],
  coupon: null, gift: { isGift: false },
  summary: { totalQuantity: 1, total: money, subtotal: money, productDiscountTotal: zero,
    personalizationTotal: zero, giftWrapFee: zero, couponDiscount: zero, vat: { includedAmount: zero },
    freeShipping: { enabled: true, qualifies: true, threshold: { ...money, amount: "700.00" }, remaining: zero } },
};
const copy = { title: "Cart", checkout: "Checkout", total: "Total", summary: "Summary", clear: "Clear",
  freeShippingQualified: "Free shipping", stock: { ok: "Available" }, errors: {}, coupon: {},
  availability: { checkoutUnavailable: "Unavailable" } };

function harness(overrides = {}) {
  const events = [], slots = [];
  let cursor = 0;
  const state = { cart, projectionReady: true, projectedCart: cart, fulfillmentCityId: 1, ...overrides };
  const mutations = { quantityErrors: new Map(), backendLimits: new Map(), projectionDirty: false, projectionPending: false,
    flushPendingMutations: async () => { events.push("flush"); return { ok: true }; },
    refreshProjection: async () => { events.push("refresh"); return state.cart; },
    canNavigate: () => true, ...overrides.mutations };
  const slot = (value) => { const index = cursor++; if (!(index in slots)) slots[index] = value; return index; };
  const stubs = {
    "@/lib/vat-presentation": vatModule.exports,
    "@/lib/api/api-error": { ApiError: class ApiError extends Error {} },
    react: { ...React, useCallback: (fn) => fn, useEffect: () => {}, useLayoutEffect: () => {},
      useRef: (value) => slots[slot({ current: value })],
      useState: (value) => { const index = slot(value); return [slots[index], (next) => { slots[index] = next; }]; },
      useTransition: () => [!!state.navigationPending, (fn) => fn()] },
    "next/image": { default: "img" },
    "@phosphor-icons/react/dist/ssr/CircleNotch": { CircleNotchIcon: "svg" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/icons": { TruckIcon: "svg", XIcon: "svg" },
    "@/components/ui/skeleton": { Skeleton: "span" },
    "@/components/ui/variant-attribute-value": { VariantAttributeValue: "span" },
    "@/features/cart/components/cart-gift": { CartGift: "gift" },
    "@/features/cart/components/cart-coupon": { CartCoupon: "coupon" },
    "@/features/cart/components/cart-recommendations": { CartRecommendationRows: "recommendations" },
    "@/features/cart/hooks/use-current-cart": { useCurrentCart: () => ({ ...state, data: state.cart }) },
    "@/features/cart/hooks/use-cart-page-mutations": { useCartPageMutations: () => mutations },
    "@/features/cart/hooks/use-cart-recommendations": { useCartRecommendations: () => ({ status: "success" }) },
    "@/features/location/components/browsing-city-provider": { useBrowsingCity: () => ({
      committedCity: { id: 1 }, isChanging: !!state.cityLocked, status: "idle" }) },
    "@/features/cart/utils/cart-checkout-context": { createCartCheckoutContextSnapshot: (value) => value,
      updateCartCheckoutContextSnapshot: (_previous, value) => value, canContinueCartCheckout: () => !state.cityLocked },
    "@/i18n/navigation": { Link: "a", useRouter: () => ({ push: (url) => events.push(url) }) },
    "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") },
    "@/lib/variant-attributes": { getVariantAttributeEntries: () => [] },
  };
  const file = new URL("../src/features/cart/components/cart-page.tsx", import.meta.url);
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const loaded = { exports: {} };
  let resize, disconnected = false;
  class Observer {
    constructor(fn) { resize = fn; }
    observe() {}
    disconnect() { disconnected = true; }
  }
  vm.runInThisContext(`(function(require,module,exports,ResizeObserver){${code}\n})`)(
    (name) => stubs[name] ?? require(name), loaded, loaded.exports, Observer);
  return { state, events, resize: () => resize(), disconnected: () => disconnected,
    render: (props = {}) => { cursor = 0; return loaded.exports.CartPage({ initialCart: cart, locale: "en",
      copy, availableCoupons: [], canUseCoupons: true, couponDiscoveryFailed: false, maxQuantity: 10, ...props }); } };
}

function nodes(tree) {
  if (!React.isValidElement(tree)) return [];
  if (typeof tree.type === "function") return nodes(tree.type(tree.props));
  return [tree, ...React.Children.toArray(tree.props.children).flatMap(nodes)];
}
const checkout = (tree) => nodes(tree).filter((node) => node.type === "button" && node.props.children === copy.checkout);

test("quantity rejection is associated with the affected line only", () => {
  const snapshot = structuredClone(cart);
  snapshot.lines.push({ ...snapshot.lines[0], id: "2" });
  const mutations = { quantityErrors: new Map([["2", { code: "validation-rejected", message: "Quantity unavailable" }]]) };
  const tree = nodes(harness({ cart: snapshot, mutations }).render());
  assert.deepEqual(tree.filter(node => node.type === "output").map(node => node.props["aria-describedby"]), [undefined, "quantity-error-2"]);
  assert.equal(tree.filter(node => node.props.role === "alert" && node.props.id === "quantity-error-2").length, 1);
});

test("cart increase controls count product lines across variants and keep stock separate", () => {
  const snapshot = structuredClone(cart);
  snapshot.lines = [
    { ...snapshot.lines[0], variant: { ...snapshot.lines[0].variant, id: "75" }, quantity: 2 },
    { ...snapshot.lines[0], id: "2", variant: { ...snapshot.lines[0].variant, id: "76" }, quantity: 2 },
  ];
  snapshot.lines.forEach(line => { line.product.maxOrderQuantity = 4; });
  const renderButtons = () => nodes(harness({ cart: snapshot, projectedCart: snapshot }).render({
    maxQuantity: 10,
    copy: { ...copy, increase: "Increase", decrease: "Decrease" },
  })).filter(node => node.type === "button" && node.props["aria-label"] === "Increase");
  assert.equal(renderButtons().length, 2);
  assert.ok(renderButtons().every(button => button.props.disabled));
  snapshot.lines[1].quantity = 1;
  assert.ok(renderButtons().every(button => !button.props.disabled));
  snapshot.lines[0].availability.available = 2;
  snapshot.lines[1].availability.available = 1;
  assert.ok(renderButtons().every(button => button.props.disabled));
});

test("zero-VAT cart omits the VAT row without changing backend totals", () => {
  const snapshot = structuredClone(cart);
  snapshot.summary.vat.rate = "0";
  snapshot.summary.vat.includedAmount = { ...money, amount: "0.00" };
  const before = JSON.stringify(snapshot.summary.total);
  const label = "Included tax fixture label";
  const tree = nodes(harness({ cart: snapshot }).render({ copy: { ...copy, vatIncluded: label } }));
  assert.equal(tree.some(node => node.props.children === label), false);
  assert.equal(JSON.stringify(snapshot.summary.total), before);
});

test("free shipping uses backend remaining and eligibility, independent of inclusive subtotal", () => {
  for (const locale of ["ar", "en"]) {
    for (const qualifies of [false, true]) {
      const snapshot = structuredClone(cart);
      snapshot.summary.subtotal = { ...money, amount: "200.00" };
      snapshot.summary.vat.rate = "15";
      snapshot.summary.freeShipping = { enabled: true, qualifies, threshold: { ...money, amount: "700.00" }, remaining: { ...money, amount: qualifies ? "0.00" : "500.00" } };
      const before = JSON.stringify(snapshot);
      const shippingCopy = JSON.parse(readFileSync(new URL(`../src/messages/${locale}/common.json`, import.meta.url), "utf8")).cartPage.summary;
      const h = harness({ cart: snapshot });
      const tree = nodes(h.render({ locale, copy: { ...copy, ...shippingCopy, summary: copy.summary } }));
      const message = qualifies ? shippingCopy.freeShippingQualified : `${shippingCopy.freeShippingRemaining}: ${new Intl.NumberFormat(locale, { style: "currency", currency: "SAR" }).format(500)}`;
      assert.ok(tree.some(node => node.props["aria-label"] === message));
      assert.ok(tree.some(node => node.props.style?.width === `${qualifies ? 100 : (200 / 700) * 100}%`));
      assert.equal(JSON.stringify(snapshot), before);
    }
  }
});

test("disabled or incomplete free shipping hides progress without an eligibility claim", () => {
  const valid = cart.summary.freeShipping;
  for (const status of [undefined, null, { ...valid, enabled: false }, { ...valid, threshold: null }, { ...valid, remaining: null },
    { ...valid, threshold: { ...money, amount: "invalid" } }, { ...valid, remaining: { ...money, amount: "-1" } }]) {
    const snapshot = structuredClone(cart);
    snapshot.summary.freeShipping = status;
    assert.equal(nodes(harness({ cart: snapshot }).render()).some(node => node.props["aria-label"] === copy.freeShippingQualified), false);
  }
});

test("Cart displays inclusive unit, line, subtotal and shipping while preserving authoritative money", () => {
  const m = amount => ({ amount, currency: "SAR" });
  for (const quantity of [1, 6]) {
    const snapshot = structuredClone(cart);
    Object.assign(snapshot.lines[0], { quantity, unitPrice: m("200"), lineTotal: m(String(200 * quantity)) });
    Object.assign(snapshot.summary, { subtotal: m(String(200 * quantity)), shippingFee: m(quantity === 1 ? "149" : "0"),
      vat: { rate: "15", includedAmount: m(quantity === 1 ? "52.35" : "180") }, total: m(quantity === 1 ? "401.35" : "1380") });
    const before = JSON.stringify(snapshot);
    for (const locale of ["ar", "en"]) {
      const h = harness({ cart: snapshot });
      const values = nodes(h.render({ locale })).filter(node => node.type === "bdi").map(node => node.props.children);
      for (const amount of [230, 230 * quantity, quantity === 1 ? 171.35 : 0, quantity === 1 ? 52.35 : 180, quantity === 1 ? 401.35 : 1380]) {
        assert.ok(values.includes(new Intl.NumberFormat(locale, { style: "currency", currency: "SAR", useGrouping: false }).format(amount)), `${locale}: ${amount}`);
      }
    }
    assert.equal(JSON.stringify(snapshot), before);
  }
});

test("Cart keeps inclusive discounts and additional fees on the same tax basis", () => {
  const m = amount => ({ amount, currency: "SAR" });
  const snapshot = structuredClone(cart);
  Object.assign(snapshot.lines[0], { discountActive: true, unitRegularPrice: m("400"), unitPrice: m("360"), lineTotal: m("370") });
  Object.assign(snapshot.summary, { subtotal: m("400"), productDiscountTotal: m("40"), couponDiscount: m("20"),
    personalizationTotal: m("10"), giftWrapFee: m("5"), shippingFee: m("15"),
    vat: { rate: "15", includedAmount: m("55.50") }, total: m("425.50") });
  const before = JSON.stringify(snapshot);
  const values = nodes(harness({ cart: snapshot }).render()).filter(node => node.type === "bdi").map(node => node.props.children).join(" ");
  for (const amount of [460, 414, 425.5, 46, 23, 11.5, 5.75, 17.25, 55.5]) {
    assert.ok(values.includes(new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(amount)));
  }
  assert.equal(JSON.stringify(snapshot), before);
});

test("Affiliate summary displays one backend discount and authoritative VAT, gross and amount due", () => {
  const m = amount => ({ amount, currency: "SAR" });
  const snapshot = structuredClone(cart);
  Object.assign(snapshot.summary, { subtotal: m("640.00"), affiliateDiscount: m("64.00"), discountTotal: m("64.00"), taxableAmount: m("576.00"), total: m("662.40"), amountDue: m("652.40"), vat: { rate: "15.00", includedAmount: m("86.40") } });
  for (const locale of ["ar", "en"]) {
    const tree = harness({ cart: snapshot }).render({ locale, copy: { ...copy, affiliateDiscount: "Affiliate discount", amountDue: "Amount due" } });
    const rows = nodes(tree).filter(node => node.type === "div" && nodes(node).some(child => child.type === "dt" && child.props.children === "Affiliate discount") && React.Children.toArray(node.props.children).some(child => child.type === "dt"));
    assert.equal(rows.length, 1);
    const money = value => new Intl.NumberFormat(locale, { style: "currency", currency: "SAR" }).format(value);
    assert.ok(nodes(rows[0]).some(node => node.type === "bdi" && node.props.children === `\u2212${money(73.6)}`));
    const dueRow = nodes(tree).find(node => node.type === "div" && React.Children.toArray(node.props.children).some(child => child.type === "dt" && child.props.children === "Amount due"));
    assert.ok(nodes(dueRow).some(node => node.type === "bdi" && node.props.children === money(652.4)));
    assert.ok(nodes(tree).some(node => node.type === "bdi" && node.props.children === money(86.4)));
    assert.ok(nodes(tree).some(node => node.type === "bdi" && node.props.children === money(662.4)));
  }
  assert.equal(snapshot.summary.affiliateDiscount.amount, "64.00");
});

test("stacking is scoped to mobile Cart and PDP and preserves main isolation", () => {
  // Structural guard only; real-browser hit-testing verifies painting and pointer targets.
  const layout = readFileSync(new URL("../src/app/[locale]/(storefront)/layout.tsx", import.meta.url), "utf8");
  const mainClass = layout.match(/<main\b[^>]*className="([^"]+)"/)[1];
  assert.ok(mainClass.split(" ").includes("isolate"));
  assert.deepEqual(mainClass.split(" ").filter((token) => token.includes("z-")), [
    "max-md:has-[[data-cart-page]]:z-10",
    "has-[[data-product-page]]:z-10",
  ]);
  const pdp = readFileSync(new URL("../src/app/[locale]/(storefront)/products/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(pdp, /<Container data-product-page\s/);
  assert.equal(harness().render().props["data-cart-page"], true);
  assert.equal(harness({ cart: { ...cart, lines: [] } }).render().props["data-cart-page"], undefined);
});

test("Cart DOM order is shipping, items, eligible coupon, gift, summary, then full-width recommendations in AR/EN", () => {
  for (const locale of ["ar", "en"]) for (const eligible of [true, false]) {
    const h = harness(), tree = h.render({ locale, canUseCoupons: eligible }), all = nodes(tree);
    const positions = [all.findIndex((n) => n.props["aria-label"] === "Free shipping"),
      all.findIndex((n) => n.type === "ul"),
      ...(eligible ? [all.findIndex((n) => n.type === "coupon")] : []),
      all.findIndex((n) => n.type === "gift"), all.findIndex((n) => n.type === "aside"),
      all.findIndex((n) => n.type === "recommendations")];
    assert.ok(positions.every((value, index) => value >= 0 && (!index || value > positions[index - 1])));
    assert.equal(all.filter((n) => n.type === "coupon").length, Number(eligible));
    const gift = all.find((n) => n.type === "gift");
    assert.equal(gift.props.gift, cart.gift);
    assert.equal(gift.props.locale, locale);
    assert.equal(all.find((n) => n.type === "aside").props.dir, locale === "ar" ? "rtl" : "ltr");
    const children = React.Children.toArray(tree.props.children);
    assert.equal(children.at(-1).type, "recommendations");
    assert.match(children.at(-2).props.className, /lg:grid-cols/);
  }
});

test("one responsive checkout action shares totals, eligibility and the existing navigation sequence", async () => {
  const h = harness(), tree = h.render(), [button] = checkout(tree);
  assert.equal(checkout(tree).length, 1);
  assert.equal(button.props.disabled, false);
  assert.equal(button.props["aria-describedby"], undefined);
  assert.equal(checkout(harness({ fulfillmentCityId: 2 }).render())[0].props["aria-describedby"], "cart-checkout-unavailable");
  const bar = nodes(tree).find((n) => n.props.ref && typeof n.props.ref === "function");
  assert.match(bar.props.className, /fixed.*mobile-bottom-navigation-height.*safe-area-inset-bottom.*md:static/);
  assert.ok(nodes(bar).some((n) => n.type === "bdi" && n.props.children === new Intl.NumberFormat("en", { style: "currency", currency: "SAR" }).format(115)));
  const request = button.props.onClick();
  assert.equal(checkout(h.render())[0].props.loading, true);
  await request;
  assert.deepEqual(h.events, ["flush", "refresh", "/checkout"]);
});

test("pending, invalid, and empty Cart states cannot expose an enabled checkout", () => {
  for (const state of [{ cityLocked: true }, { projectionReady: false }, { isError: true },
    { mutations: { projectionPending: true } }, { mutations: { projectionDirty: true } },
    { navigationPending: true }, { fulfillmentCityId: 2 }]) {
    assert.equal(checkout(harness(state).render())[0].props.disabled, true);
  }
  for (const state of [{ cart: { ...cart, lines: [] } }, { isPending: true }, { cart: null, isError: true }]) {
    assert.equal(checkout(harness(state).render()).length, 0);
  }
});

test("checkout does not navigate after a rejected flush or an unavailable refreshed Cart", async () => {
  for (const mutations of [{ flushPendingMutations: async () => ({ ok: false }) },
    { refreshProjection: async () => ({ ...cart, lines: [] }) }, { canNavigate: () => false }]) {
    const h = harness({ mutations });
    await checkout(h.render())[0].props.onClick();
    assert.ok(!h.events.includes("/checkout"));
  }
});

test("mobile content clearance follows the checkout bar height and observer cleanup", () => {
  const h = harness(), tree = h.render();
  assert.match(tree.props.className, /pb-\[calc\(var\(--cart-checkout-height/);
  assert.match(tree.props.className, /scroll-mb/);
  const bar = nodes(tree).find((n) => typeof n.props.ref === "function");
  const values = new Map(); let height = 80;
  const cleanup = bar.props.ref({ closest: () => ({ style: {
    setProperty: (key, value) => values.set(key, value), removeProperty: (key) => values.delete(key),
  } }), getBoundingClientRect: () => ({ height }) });
  assert.equal(values.get("--cart-checkout-height"), "80px");
  height = 130; h.resize();
  assert.equal(values.get("--cart-checkout-height"), "130px");
  cleanup(); assert.equal(h.disconnected(), true); assert.equal(values.size, 0);
});
