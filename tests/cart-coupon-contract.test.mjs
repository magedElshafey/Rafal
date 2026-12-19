import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
function loadSource(relative) {
  const base = path.join(root, relative);
  const filename = [base, `${base}.ts`].find(existsSync);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const loaded = { exports: {} };
  vm.runInNewContext(outputText, {
    module: loaded, exports: loaded.exports,
    require: (specifier) => specifier.startsWith("@/")
      ? loadSource(`src/${specifier.slice(2)}`) : require(specifier),
  }, { filename });
  return loaded.exports;
}
const { parseCartResponse, CartContractError } = loadSource("src/features/cart/api/parse-cart-dto");
const { mapCartData } = loadSource("src/features/cart/api/cart-mapper");
const plain = (value) => JSON.parse(JSON.stringify(value));
const affiliate = () => ({ code: "SARA10", type: "affiliate", applied: true, percent: "10.00", discount: "50.00" });

// Synthetic Cart envelope around the supplied coupon fragment, NOT a captured live response.
// Totals are fixed test inputs: these tests do not calculate Affiliate pricing.
function fixture(coupon = null) {
  return {
    success: true, message: "Synthetic Cart",
    data: {
      country_code: "SA", currency: { code: "SAR", symbol: "ر.س", decimals: 2 },
      city: { id: 1, name: "Test city" }, items_count: 1, lines_count: 1,
      items: [{
        id: 1, quantity: 1, personalization: { text: "Test", language: "en" },
        stock: { status: "ok", available: 3 },
        availability: { city_id: 1, available: 3, in_stock: true },
        product: { id: 2, name: "Test product", slug: "test", image: null, personalizable: true },
        variant: { id: 3, sku: "TEST", attributes: {} },
        unit_regular_price: "500.00", unit_price: "500.00", discount_active: false,
        personalization_fee: "0.00", line_total: "500.00",
      }],
      totals: {
        lines: [{ unit_regular_price: "500.00", unit_price: "500.00", discount_per_unit: "0.00",
          quantity: 1, line_subtotal: "500.00", personalization_fee: "0.00", line_total: "500.00", discount_active: false }],
        items_count: 1, lines_count: 1, subtotal: "500.00", product_discount_total: "0.00",
        personalization_total: "0.00", coupon_discount: "0.00", gift_wrap_fee: "0.00", shipping_fee: null,
        free_shipping: { enabled: false, threshold: null, qualifies: false, remaining: null },
        total: "575.00", vat: { rate: "15.00", included_amount: "75.00" }, currency: "SAR",
      },
      coupon,
      gift: { is_gift: false, is_anonymous: false, gift_message: null, gift_wrap: false, recipient: null },
    },
  };
}
function parseAndMap(payload) {
  const dto = parseCartResponse(payload);
  return { dto, cart: mapCartData(dto.data) };
}

for (const type of [undefined, "fixed", "percent"]) {
  test(`store coupon (${type ?? "legacy omitted type"}) retains existing fields`, () => {
    const coupon = { code: "WELCOME20", name: "Welcome", applied: true, discount: "20.00",
      ...(type === undefined ? {} : { type }) };
    const { dto, cart } = parseAndMap(fixture(coupon));
    assert.deepEqual(plain(dto.data.coupon), coupon);
    assert.deepEqual(plain(cart.coupon), { ...coupon, discount: { amount: "20.00", currency: "SAR" } });
    assert.equal("percent" in cart.coupon, false);
  });
}

test("documented Affiliate coupon without name retains classification and public values", () => {
  const { dto, cart } = parseAndMap(fixture(affiliate()));
  assert.deepEqual(plain(dto.data.coupon), affiliate());
  assert.deepEqual(plain(cart.coupon), { ...affiliate(), discount: { amount: "50.00", currency: "SAR" } });
  assert.equal("name" in cart.coupon, false);
});

test("Affiliate optional name and decimal-string precision survive mapping", () => {
  const coupon = { ...affiliate(), name: "Optional name", percent: "10.000000000000000001", discount: "50.000000000000000009" };
  const { dto, cart } = parseAndMap(fixture(coupon));
  assert.deepEqual(plain(dto.data.coupon), coupon);
  assert.equal(cart.coupon.name, coupon.name);
  assert.equal(cart.coupon.percent, coupon.percent);
  assert.equal(cart.coupon.discount.amount, coupon.discount);
});

test("existing numeric decimal compatibility remains available", () => {
  const { cart } = parseAndMap(fixture({ ...affiliate(), percent: 10, discount: 50 }));
  assert.equal(cart.coupon.percent, "10");
  assert.equal(cart.coupon.discount.amount, "50");
});

test("null coupon and existing nullable cart fields remain intact", () => {
  const { dto, cart } = parseAndMap(fixture());
  assert.equal(dto.data.coupon, null);
  assert.equal(cart.coupon, null);
  assert.equal(cart.summary.shippingFee, null);
  assert.equal(cart.gift.recipient, null);
  assert.equal(cart.gift.message, null);
});

test("Phase 03 gift aliases, hide-price false, product shipping and first-order money map without calculation", () => {
  const payload = fixture();
  payload.data.gift = { ...payload.data.gift, is_gift: true, is_anonymous: false,
    gift_message: "legacy", card_text: "Current card", sender_name: "Mona", hide_price: false };
  payload.data.totals.free_shipping_by_products = true;
  payload.data.totals.first_order_discount = { percent: "10.00", amount: "40.0000001", order_number_in_offer: 1, orders_in_offer: 3 };
  payload.data.totals.first_order_discount_amount = "40.0000001";
  const { cart } = parseAndMap(payload);
  assert.equal(cart.gift.message, "Current card");
  assert.equal(cart.gift.senderName, "Mona");
  assert.equal(cart.gift.hidePrice, false);
  assert.equal(cart.summary.freeShippingByProducts, true);
  assert.equal(cart.summary.firstOrderDiscount.amount.amount, "40.0000001");
  assert.equal(cart.summary.firstOrderDiscountAmount.amount, "40.0000001");
  assert.equal(cart.summary.total.amount, "575.00");
  payload.data.gift = { ...payload.data.gift, is_anonymous: true, sender_name: "stale", card_text: null };
  payload.data.totals.first_order_discount = null;
  const anonymous = parseAndMap(payload).cart;
  assert.equal(anonymous.gift.senderName, null);
  assert.equal(anonymous.gift.message, null);
  assert.equal(anonymous.gift.hidePrice, false);
  assert.equal(anonymous.summary.firstOrderDiscount, null);
  assert.equal(parseAndMap(fixture()).cart.gift.hidePrice, true);
  payload.data.totals.free_shipping_by_products = false;
  assert.equal(parseAndMap(payload).cart.summary.freeShippingByProducts, false);
});

test("invalid unapplied store and Affiliate coupons retain reason without financial metadata", () => {
  for (const coupon of [affiliate(), { code: "STORE", name: "Store", discount: "0.00" }]) {
    const invalid = { code: coupon.code, applied: false, reason: "Coupon not found." };
    const { dto, cart } = parseAndMap(fixture(invalid));
    assert.deepEqual(plain(dto.data.coupon), invalid);
    assert.deepEqual(plain(cart.coupon), invalid);
  }
});

for (const field of ["percent", "discount"]) {
  for (const value of [undefined, null, "", "abc", "-1", "1e2", -1, NaN, Infinity, {}, true]) {
    test(`Affiliate ${field} rejects ${String(value)}`, () => {
      assert.throws(() => parseCartResponse(fixture({ ...affiliate(), [field]: value })),
        (error) => error instanceof CartContractError && error.message.includes(`coupon.${field}`));
    });
  }
}

test("malformed identity, applied flag and optional name fail closed", () => {
  for (const patch of [{ code: null }, { code: 10 }, { applied: "true" }, { applied: undefined }, { name: null }, { name: 10 }]) {
    assert.throws(() => parseCartResponse(fixture({ ...affiliate(), ...patch })), CartContractError);
  }
  for (const type of [undefined, "fixed", "percent"]) {
    assert.throws(() => parseCartResponse(fixture({ code: "STORE", type, applied: true, discount: "20.00" })), CartContractError);
  }
});

test("unknown or invalid explicit types cannot become store or Affiliate coupons", () => {
  for (const type of ["unknown", "Affiliate", "", null, 1, true, {}]) {
    assert.throws(() => parseCartResponse(fixture({ ...affiliate(), name: "Present", type })),
      (error) => error instanceof CartContractError && error.message.includes("coupon.type"));
  }
});

test("coupon extension leaves the rest of Cart data unchanged and does not mutate input", () => {
  const payload = fixture(affiliate());
  const before = structuredClone(payload);
  const result = parseAndMap(payload);
  const baseline = parseAndMap(fixture());
  assert.deepEqual(plain({ ...result.dto.data, coupon: null }), plain(baseline.dto.data));
  assert.deepEqual(plain({ ...result.cart, coupon: null }), plain(baseline.cart));
  assert.deepEqual(payload, before);
});

test("parser and mapper allowlist coupon fields instead of leaking private finances", () => {
  const privateFields = { affiliate_commission_base: "450.00", commission_rate: "20.00", earnings: "90.00", affiliate_id: 99 };
  const payload = fixture({ ...affiliate(), ...privateFields });
  Object.assign(payload.data, privateFields);
  Object.assign(payload.data.totals, privateFields);
  const { dto, cart } = parseAndMap(payload);
  assert.deepEqual(plain(dto.data.coupon), affiliate());
  for (const field of Object.keys(privateFields)) {
    assert.equal(JSON.stringify(dto).includes(`"${field}"`), false);
    assert.equal(JSON.stringify(cart).includes(`"${field}"`), false);
  }
  // Exercise mapper allowlisting independently of parser filtering.
  Object.assign(dto.data.coupon, privateFields);
  assert.deepEqual(plain(mapCartData(dto.data).coupon), plain(cart.coupon));
});
