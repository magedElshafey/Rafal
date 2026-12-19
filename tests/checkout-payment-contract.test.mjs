import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const fixture = (name) => JSON.parse(readFileSync(path.join(root, `tests/fixtures/checkout-payment-${name}.json`), "utf8"));

function harness() {
  const calls = [];
  const state = { payload: fixture("methods"), deleted: 0 };
  const modules = new Map();
  const forbidden = () => { throw new Error("Unexpected logging, persistence or network access"); };
  function load(relative) {
    const filename = path.join(root, `${relative}.ts`);
    if (modules.has(filename)) return modules.get(filename);
    const loadedModule = { exports: {} };
    const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    } }).outputText;
    vm.runInNewContext(code, {
      module: loadedModule, exports: loadedModule.exports, URL, Headers, FormData, Request, Response,
      console: { log: forbidden, error: forbidden, warn: forbidden, info: forbidden, debug: forbidden },
      localStorage: { setItem: forbidden }, sessionStorage: { setItem: forbidden },
      fetch: forbidden,
      require: (name) => name === "server-only" ? {} : name === "next-intl" ? {
        hasLocale: (locales, locale) => locales.includes(locale),
      } : name === "@/i18n/routing" ? load("src/i18n/routing") : name === "@/features/cart/server/cart-auth-context" ? {
        resolveCartTransportIdentity: async () => state.identity ?? ({ kind: "guest", token: "synthetic-guest" }),
      } : name === "@/features/cart/server/guest-cart-session" ? {
        deleteGuestCartToken: async () => { state.deleted += 1; },
      } : name === "@/lib/api/server-api" ? {
        serverApi: { request: async (request) => { calls.push(request); if (state.error) throw state.error; return state.payload; } },
      } : name.startsWith("@/") ? load(`src/${name.slice(2)}`) : require(name),
    }, { filename });
    modules.set(filename, loadedModule.exports);
    return loadedModule.exports;
  }
  return { load, calls, state };
}
const h = harness();
const { parseCheckoutPlaceResponse: parse } = h.load("src/features/checkout/api/parse-checkout-place-dto");
const { normalizeCheckoutPayment: normalize } = h.load("src/features/checkout/api/normalize-checkout-payment");
const { mapCheckoutPlaceResult: legacy } = h.load("src/features/checkout/api/checkout-place-mapper");
const { parseCheckoutPaymentMethodsResponse: methods } = h.load("src/features/checkout/api/parse-checkout-payment-methods-dto");
const outcome = (payload) => normalize(parse(payload));

test("conflict classifier uses only confirmed upstream messages and HTTP 409", () => {
  const classify = h.load("src/features/checkout/api/checkout-conflict-kind").checkoutConflictKind;
  assert.equal(classify(409, "You cannot use your own code."), "self-referral");
  assert.equal(classify(409, "Order total was updated, please review."), "order-total-updated");
  assert.equal(classify(422, "You cannot use your own code."), null);
  assert.equal(classify(409, "لا يمكنك استخدام كودك الخاص"), null); // UI copy is not captured upstream evidence.
  assert.equal(classify(409, "Another conflict"), null);
});

const hostedFixture = () => JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-place-hosted.json"), "utf8"));

test("supplied Tabby order structure uses existing hosted mapping, preserving money and pending state", () => {
  // Runtime structure with synthetic identity/URL/reference and future expiry.
  const payload = JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-place-tabby.json"), "utf8"));
  const parsed = parse(payload);
  assert.equal(parsed.data.money.total, "746.35");
  const result = legacy(parsed, undefined, { buyer: { kind: "authenticated" }, paymentMethod: "tabby" });
  assert.equal(result.kind, "hosted-payment-required");
  assert.equal(result.handoff.paymentUrl, payload.meta.payment.payment_url);
  assert.equal(result.handoff.chargeId, "synthetic-opaque-reference");
  assert.equal(result.loyalty.amount_due, "746.35");
  assert.equal(normalize(parsed).kind, "hosted-payment-pending");
  for (const url of ["http://checkout.tabby.sa/pay", "https://checkout.tabby.sa.evil.example/pay", "https://sub.checkout.tabby.sa/pay", "https://checkout.tabby.ai/pay", "https://user:pass@checkout.tabby.sa/pay", "https://checkout.tabby.sa:444/pay", "https://checkout.tabby.sa/has space", "https://checkout.tabby.sa/\\evil"]) {
    const changed = structuredClone(payload); changed.meta.payment.payment_url = url;
    assert.throws(() => legacy(parse(changed), undefined, { buyer: { kind: "authenticated" }, paymentMethod: "tabby" }));
  }
});

test("Tamara uses the shared hosted result and rejects lookalike redirect hosts", () => {
  const payload = JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-place-tabby.json"), "utf8"));
  payload.data.payment.method = "tamara";
  payload.meta.payment.payment_url = "https://checkout.tamara.co/pay?session=synthetic";
  const result = legacy(parse(payload), undefined, { buyer: { kind: "authenticated" }, paymentMethod: "tamara" });
  assert.equal(result.kind, "hosted-payment-required");
  assert.equal(result.handoff.paymentUrl, payload.meta.payment.payment_url);
  for (const url of ["http://checkout.tamara.co/pay", "https://checkout.tamara.co.evil.example/pay", "https://user@checkout.tamara.co/pay", "https://checkout.tamara.co:444/pay"]) {
    const invalid = structuredClone(payload); invalid.meta.payment.payment_url = url;
    assert.throws(() => legacy(parse(invalid), undefined, { buyer: { kind: "authenticated" }, paymentMethod: "tamara" }));
  }
});

test("BNPL metadata survives discovery; invalid metadata disables only Tabby", () => {
  const bnpl = { available: true, reason: null, min_amount: "1.00", max_amount: "5000.00", instalments: 4, instalment_amount: null };
  const payload = { success: true, message: "Test", data: { card: { label: "Card", icon: "card" }, tabby: { label: "Tabby", icon: "tabby", bnpl } } };
  assert.equal(JSON.stringify(methods(payload).data.tabby.bnpl), JSON.stringify(bnpl));
  for (const invalid of [undefined, null, {}, { ...bnpl, available: "true" }, { ...bnpl, instalment_amount: 5 }, { ...bnpl, instalments: 0 }]) {
    const parsed = methods({ ...payload, data: { ...payload.data, tabby: { ...payload.data.tabby, bnpl: invalid } } });
    assert.equal(parsed.data.tabby.bnpl, invalid === undefined ? undefined : null);
    assert.equal(parsed.data.card.label, "Card");
  }
});

test("documented registered COD result confirms collection without a gateway or paid status", () => {
  const payload = JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-guest-otp.json"), "utf8"));
  payload.data.status = "confirmed";
  payload.data.requires_verification = false;
  payload.data.payment = { method: "cod", status: "pending_collection", paid_at: null };
  payload.meta = { requires_verification: false, payment: null };
  assert.equal(outcome(payload).kind, "cod-confirmed");
  const result = legacy(parse(payload), undefined, { buyer: { kind: "authenticated" }, paymentMethod: "cod" });
  assert.equal(result.kind, "confirmed");
  assert.equal(result.money.total, "488.73");
  assert.equal("handoff" in result, false);
  assert.throws(() => legacy(parse(payload), undefined, { buyer: { kind: "guest" }, paymentMethod: "cod" }));
  payload.data.status = "AwaitingPayment";
  assert.throws(() => legacy(parse(payload), undefined, { buyer: { kind: "authenticated" }, paymentMethod: "cod" }));
});

test("COD discovery retains unavailable maximum message without changing online methods", () => {
  const payload = fixture("methods");
  payload.data.cod = {
    available: false, reason: "amount_exceeds_max", message: "COD unavailable for this amount",
    fee: "10.00", max_order_amount: "1000.00",
  };
  const result = methods(payload);
  assert.equal(result.data.cod.cod.available, false);
  assert.equal(result.data.cod.cod.reason, "amount_exceeds_max");
  assert.equal(result.data.cod.cod.message, "COD unavailable for this amount");
  assert.equal(result.data.cod.label, undefined);
  assert.equal(result.data.card.label, payload.data.card.label);
  payload.data.cod = { available: "false", message: "Malformed COD" };
  assert.equal(methods(payload).data.cod.cod, null);
  assert.equal(methods(payload).data.card.label, payload.data.card.label);
});

test("known missing-email rejection survives the private boundary without leaking raw errors or cleaning the cart", async () => {
  const server = harness();
  server.state.identity = { kind: "authenticated", bearerToken: "synthetic-account" };
  server.state.payload = { success: false, message: "أضف بريدك الإلكتروني في ملفك الشخصي للدفع عبر تابي أو تمارا." };
  const response = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("tabby"));
  assert.equal((await response.json()).code, "checkout-email-required");
  assert.equal(server.calls.length, 1);
  assert.equal(server.state.deleted, 0);
  server.state.payload.message = "SQL confidential internal error";
  const unknown = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("tabby"));
  assert.equal((await unknown.json()).code, "checkout-rejected");
  const { ApiError } = server.load("src/lib/api/api-error");
  const { isDefinitivePrePlaceRejection } = server.load("src/features/checkout/utils/checkout-place-attempt");
  for (const upstreamStatus of [400, 409, 422, 500]) {
    server.state.error = new ApiError({ status: upstreamStatus, message: "أضف بريدك الإلكتروني في ملفك الشخصي للدفع عبر تابي أو تمارا." });
    const result = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("tabby"));
    const errorBody = await result.json();
    assert.equal(errorBody.code, "checkout-email-required");
    assert.equal(isDefinitivePrePlaceRejection(new ApiError({ status: result.status, code: errorBody.code, message: "safe" })), false);
    assert.equal(server.state.deleted, 0);
  }
});
test("Place 409 with valid totals carries backend feedback and permits review without affiliate classification", async () => {
  const evidence = JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-affiliate-conflicts.json"), "utf8"));
  const server = harness();
  server.state.identity = { kind: "authenticated", bearerToken: "synthetic-account" };
  const { ApiError } = server.load("src/lib/api/api-error");
  server.state.error = new ApiError({ status: 409, message: evidence.selfReferral.message, details: { totals: { ...evidence.after, affiliate_commission_base: "PRIVATE" } } });
  const response = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("card"));
  const body = await response.json();
  assert.equal(body.code, "checkout-changed");
  assert.equal(body.message, evidence.selfReferral.message);
  assert.equal(body.totals.affiliate_discount, "0.00");
  assert.equal(body.totals.total, "144.90");
  assert.equal(JSON.stringify(body).includes("PRIVATE"), false);
  assert.equal(server.state.deleted, 0);
  const { isDefinitivePrePlaceRejection } = server.load("src/features/checkout/utils/checkout-place-attempt");
  assert.equal(isDefinitivePrePlaceRejection(new ApiError({ status: 409, code: body.code, message: "safe", details: body.totals })), true);
  assert.equal(isDefinitivePrePlaceRejection(new ApiError({ status: 409, code: body.code, message: "safe", details: [] })), false);
  server.state.error = new ApiError({ status: 409, message: "رسالة تضارب من الخادم", details: { totals: evidence.after } });
  const localized = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("card"));
  assert.equal((await localized.json()).message, "رسالة تضارب من الخادم");
  server.state.error = new ApiError({ status: 409, message: "Unrelated conflict", details: { totals: { total: "invalid" } } });
  const uncertain = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("card"));
  assert.deepEqual(await uncertain.json(), { code: "checkout-conflict-uncertain" });
});

test("browser Place boundary retains localized private conflict message in ApiError", async () => {
  const { ApiError } = h.load("src/lib/api/api-error");
  const filename = path.join(root, "src/features/checkout/api/checkout-place-mutation.ts");
  const loadedModule = { exports: {} };
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  } }).outputText;
  vm.runInNewContext(source, {
    module: loadedModule, exports: loadedModule.exports, Response, URLSearchParams,
    fetch: async () => Response.json({ code: "checkout-changed", message: "رسالة تضارب من الخادم", totals: fixture("methods").data }, { status: 409 }),
    require: (name) => name === "@/features/checkout/api/parse-checkout-conflict-totals"
      ? { parseCheckoutConflictTotals: () => ({ total: "144.90" }) }
      : name === "@/lib/api/api-error" ? { ApiError } : {},
  }, { filename });
  await assert.rejects(loadedModule.exports.placeCheckoutFromBrowser("ar-SA", {}), error => {
    assert.equal(error.status, 409);
    assert.equal(error.code, "checkout-changed");
    assert.equal(error.message, "رسالة تضارب من الخادم");
    return true;
  });
});

for (const method of ["apple_pay", "tap", "tabby"]) {
  test(`${method}: new Guest OTP evidence does not expand authenticated OTP or Guest direct hosted Place`, () => {
    const otp = JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-guest-otp.json"), "utf8"));
    otp.data.payment.method = method;
    assert.throws(() => legacy(parse(otp), undefined, { buyer: { kind: "authenticated" }, paymentMethod: method }));
    const hosted = hostedFixture(); hosted.data.payment.method = method;
    assert.throws(() => legacy(parse(hosted), undefined, { buyer: { kind: "guest" }, paymentMethod: method }));
  });
}
const hostedRequest = (method = "card") => new Request("https://store.example.invalid/api/checkout/place?locale=en-SA", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ destination: { kind: "saved-address", addressId: 1, cityId: 1 }, shippingMethodId: 1, expectedTotal: "100.00", buyer: { kind: "authenticated" }, paymentMethod: method }),
});

test("private Place boundary rejects unfinished COD before creating an order", async () => {
  const server = harness();
  server.state.identity = { kind: "authenticated", bearerToken: "synthetic-account" };
  const response = await server.load("src/app/api/checkout/place/route").POST(hostedRequest("cod"));
  assert.equal(response.status, 422);
  assert.equal((await response.json()).code, "cod-unavailable");
  assert.equal(server.calls.length, 0);
});

test("Guest supported methods retain identity through private input and serializer boundaries", () => {
  const input = { destination: { kind: "one-time-address", address: { recipientName: "Test", recipientPhone: "+966501234567", cityId: 1, district: "Test", streetDetails: "Test" } }, shippingMethodId: 1, expectedTotal: "100.00", buyer: { kind: "guest", name: "Test", email: "test@example.invalid", phone: "+966501234567" } };
  const parseInput = h.load("src/features/checkout/server/parse-checkout-place-request").parseCheckoutPlaceRequest;
  const serialize = h.load("src/features/checkout/api/checkout-place-serializer").serializeCheckoutPlaceRequest;
  assert.equal(serialize(parseInput(input)).payment_method, "card");
  for (const paymentMethod of ["card", "apple_pay", "tap", "tabby", "tamara", "future_provider"]) {
    const parsed = parseInput({ ...input, paymentMethod });
    assert.equal(parsed.paymentMethod, paymentMethod);
    assert.equal(serialize(parsed).payment_method, paymentMethod);
    assert.equal(serialize(parsed)["guest[phone]"], input.buyer.phone);
  }
  for (const paymentMethod of ["bank_transfer", "invalid-code!"]) {
    assert.equal(parseInput({ ...input, paymentMethod }), null);
    assert.throws(() => serialize({ ...input, paymentMethod }));
  }
});

for (const method of ["card", "apple_pay", "tap", "tabby"]) {
  test(`Guest ${method} Place: full parser and private route return OTP with original identity`, async () => {
    const server = harness();
    server.state.payload = JSON.parse(readFileSync(path.join(root, "tests/fixtures/checkout-guest-otp.json"), "utf8"));
    server.state.payload.data.payment.method = method;
    const response = await server.load("src/app/api/checkout/place/route").POST(new Request("https://store.example.invalid/api/checkout/place?locale=en-SA", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        destination: { kind: "one-time-address", address: { recipientName: "Test", recipientPhone: "+966501234567", cityId: 1, district: "Test", streetDetails: "Test" } },
        shippingMethodId: 1, expectedTotal: "100.00", buyer: { kind: "guest", name: "Test", email: "test@example.invalid", phone: "0501234567" }, paymentMethod: method,
      }),
    }));
    assert.equal(response.status, 200);
    const result = server.load("src/features/checkout/api/parse-checkout-place-result").parseCheckoutPlaceResult(await response.json());
    assert.equal(result.kind, "verification-required");
    assert.equal(result.orderNumber, "RF-SYNTHETIC-GUEST");
    assert.equal(result.verificationExpiresAt, "2099-01-01T00:00:00Z");
    assert.equal("handoff" in result, false);
    assert.equal(server.calls.length, 1);
    assert.equal(server.calls[0].body.get("payment_method"), method);
    assert.equal(server.calls[0].body.get("guest[phone]"), "+966501234567");
    assert.equal(server.calls[0].headers.Authorization, undefined);
    assert.equal(server.state.deleted, 1);
  });
}

test("new methods cannot use the legacy missing-payment confirmation exception", () => {
  for (const paymentMethod of ["apple_pay", "tap", "tabby"]) {
    const response = hostedFixture();
    response.data.status = "confirmed";
    delete response.data.payment; response.meta = null;
    assert.throws(() => legacy(parse(response), undefined, { buyer: { kind: "authenticated" }, paymentMethod }));
  }
});

for (const method of ["card", "apple_pay", "tap", "tabby"]) {
  test(`observed authenticated ${method}: real route, upstream parser, mapper and private parser preserve hosted identity`, async () => {
    const server = harness();
    server.state.identity = { kind: "authenticated", bearerToken: "synthetic-account" };
    server.state.payload = hostedFixture();
    server.state.payload.data.payment.method = method;
    const response = await server.load("src/app/api/checkout/place/route").POST(hostedRequest(method));
    assert.equal(response.status, 200);
    const result = server.load("src/features/checkout/api/parse-checkout-place-result").parseCheckoutPlaceResult(await response.json());
    assert.equal(result.kind, "hosted-payment-required");
    assert.equal(result.orderNumber, "RF-SYNTHETIC-HOSTED");
    assert.ok(result.handoff.paymentUrl === server.state.payload.meta.payment.payment_url);
    assert.equal("money" in result, false);
    assert.equal(server.calls.length, 1);
    assert.equal(server.calls[0].body.get("payment_method"), method);
    assert.ok(server.calls[0].headers.Authorization === "Bearer synthetic-account");
    assert.equal(server.calls[0].body.has("guest[phone]"), false);
    assert.equal(server.state.deleted, 0);
  });
}

for (const [name, mutate] of [
  ["missing URL", data => { delete data.meta.payment.payment_url; }],
  ["unsafe host", data => { data.meta.payment.payment_url = "https://unsafe.example.invalid/pay"; }],
  ["HTTP", data => { data.meta.payment.payment_url = "http://checkout.tap.company/pay"; }],
  ["credentials", data => { data.meta.payment.payment_url = "https://user@checkout.tap.company/pay"; }],
  ["port", data => { data.meta.payment.payment_url = "https://checkout.tap.company:444/pay"; }],
  ["expired", data => { data.meta.payment.expires_at = "2000-01-01T00:00:00Z"; }],
  ["invalid expiry", data => { data.meta.payment.expires_at = "tomorrow"; }],
  ["missing charge", data => { delete data.meta.payment.charge_id; }],
  ["method mismatch", data => { data.data.payment.method = "apple_pay"; }],
  ["unsuccessful", data => { data.success = false; }],
  ["paid without evidence", data => { data.data.status = "confirmed"; data.data.payment.status = "paid"; delete data.meta.payment; }],
]) {
  test(`authenticated hosted ${name}: one upstream request, no unsafe result or cleanup`, async () => {
    const server = harness();
    server.state.identity = { kind: "authenticated", bearerToken: "synthetic-account" };
    server.state.payload = hostedFixture(); mutate(server.state.payload);
    const response = await server.load("src/app/api/checkout/place/route").POST(hostedRequest());
    assert.ok(response.status >= 400);
    const result = await response.json();
    assert.equal("handoff" in result, false);
    assert.equal("kind" in result, false);
    assert.equal(server.calls.length, 1);
    assert.equal(server.state.deleted, 0);
  });
}

test("discovery preserves backend codes/order including unknown methods; empty is explicit", () => {
  const payload = fixture("methods");
  payload.data.future_gateway = { label: "Future", icon: "unknown" };
  const result = methods(payload);
  assert.equal(Object.keys(result.data).join(","), "card,apple_pay,bank_transfer,tap,future_gateway");
  assert.equal(result.data.tap.label, payload.data.tap.label);
  assert.equal(Object.keys(methods({ ...payload, data: {} }).data).length, 0);
});

test("discovery rejects malformed envelopes and entries", () => {
  for (const data of [undefined, null, [], "methods", { tap: null }, { tap: { label: "", icon: "card" } }, { tap: { label: "Tap", icon: 1 } }]) {
    assert.throws(() => methods({ success: true, message: "", data }), /Invalid Checkout API payload/);
  }
});

test("server discovery uses existing identity headers, locale and cancellation without exposing credentials", async () => {
  const server = harness();
  const { getCheckoutPaymentMethods } = server.load("src/features/checkout/api/checkout-api.server");
  const signal = new AbortController().signal;
  for (const identity of [{ kind: "guest", token: "synthetic-guest" }, { kind: "authenticated", bearerToken: "synthetic-account" }]) {
    const result = await getCheckoutPaymentMethods(identity, "ar-SA", signal);
    const call = server.calls.at(-1);
    assert.equal(call.path, "/checkout/payment-methods");
    assert.equal(call.method, "GET");
    assert.equal(call.locale, "ar-SA");
    assert.equal(call.signal, signal);
    assert.equal(Object.keys(call.headers).join(), identity.kind === "guest" ? "X-Cart-Token" : "Authorization");
    assert.equal(result.map((method) => method.code).join(), "card,apple_pay,bank_transfer,tap");
    assert.equal(JSON.stringify(result).includes("synthetic-"), false);
  }
  server.state.payload.success = false;
  await assert.rejects(getCheckoutPaymentMethods({ kind: "guest", token: "synthetic" }, "en-SA"), /unavailable/);
  server.state.payload = { success: true, message: "", data: {} };
  assert.equal((await getCheckoutPaymentMethods({ kind: "guest", token: "synthetic" }, "en-SA")).length, 0);
});

test("supplied immediate paid shape preserves missing verification and legacy VAT without invention", () => {
  const result = outcome(fixture("paid"));
  assert.equal(result.kind, "paid");
  assert.equal(result.nextAction, "confirm");
  assert.equal(result.order.status, "confirmed");
  assert.equal(result.verification.required, null);
  assert.equal(result.money.format, "vat-amount");
  assert.equal(result.money.vatAmount, "18.26");
  assert.equal("taxableAmount" in result.money, false);
  assert.equal("handoff" in result, false);
  assert.equal(legacy(parse(fixture("paid"))).kind, "confirmed");
});

test("supplied Tap shape is pending, retains handoff only there, and cannot reach existing confirmation", () => {
  const payload = fixture("pending");
  const result = outcome(payload);
  assert.equal(result.kind, "hosted-payment-pending");
  assert.equal(result.nextAction, "hosted-payment");
  assert.equal(result.order.status, "new");
  assert.equal(result.payment.status, "pending");
  assert.equal(result.payment.paidAt, null);
  assert.equal(result.money.format, "nested-vat");
  // Boolean comparisons avoid printing handoff values in assertion diagnostics.
  assert.ok(result.handoff.paymentUrl === payload.meta.payment.payment_url);
  assert.ok(result.handoff.chargeId === payload.meta.payment.charge_id);
  assert.ok(result.handoff.expiresAt === payload.meta.payment.expires_at);
  assert.throws(() => legacy(parse(payload)), /supported by the existing Checkout flow/);
});

function oldOrder(status, verification) {
  const payload = fixture("pending");
  delete payload.data.payment;
  payload.meta = null;
  payload.data.status = status;
  payload.data.requires_verification = verification;
  return payload;
}

test("established OTP and non-payment confirmation remain compatible without claiming paid", () => {
  const otp = oldOrder("pending_verification", true);
  assert.equal(outcome(otp).kind, "verification-required");
  assert.equal(legacy(parse(otp)).kind, "verification-required");
  const confirmed = oldOrder("confirmed", false);
  assert.equal(outcome(confirmed).kind, "unresolved");
  assert.equal(legacy(parse(confirmed)).kind, "confirmed");
  const paid = fixture("pending");
  paid.meta = null;
  paid.data.status = "confirmed";
  paid.data.payment = fixture("paid").data.payment;
  assert.equal(legacy(parse(paid)).kind, "confirmed");
});

test("missing payment and unknown states cannot become paid or a new legacy confirmation", () => {
  for (const status of ["new", "cancelled", "unknown"]) {
    const payload = oldOrder(status, false);
    assert.equal(outcome(payload).kind, "unresolved");
    assert.throws(() => legacy(parse(payload)));
  }
  const payload = oldOrder("confirmed", false);
  delete payload.data.requires_verification;
  assert.equal(outcome(payload).kind, "unresolved");
  assert.throws(() => legacy(parse(payload)));
});

test("contradictory and unsupported states fail closed without carrying handoff URLs", () => {
  const changes = [
    (p) => { p.success = false; },
    (p) => { p.data.status = "confirmed"; },
    (p) => { p.data.payment.status = "paid"; },
    (p) => { p.data.requires_verification = true; },
    (p) => { p.meta.requires_verification = true; },
    (p) => { p.data.payment.paid_at = p.data.placed_at; },
    (p) => { p.data.payment.method = "invalid-code!"; },
    (p) => { delete p.data.requires_verification; },
  ];
  for (const change of changes) {
    const payload = fixture("pending"); change(payload);
    const result = outcome(payload);
    assert.equal(result.kind, "unresolved");
    assert.equal("handoff" in result, false);
    assert.throws(() => legacy(parse(payload)));
  }
  const paid = fixture("paid"); paid.data.requires_verification = true;
  assert.equal(outcome(paid).kind, "unresolved");
});

test("missing or malformed handoff fails closed and errors never contain sensitive values", () => {
  const absent = fixture("pending"); delete absent.meta.payment;
  assert.equal(outcome(absent).reason, "missing-handoff");
  for (const field of ["payment_url", "charge_id", "expires_at"]) {
    const payload = fixture("pending"); delete payload.meta.payment[field];
    assert.throws(() => parse(payload), /Invalid Checkout API payload/);
  }
  for (const url of ["secret-sentinel", "javascript:secret-sentinel", "http://example.invalid/secret-sentinel", "https://user:secret-sentinel@example.invalid/"]) {
    const payload = fixture("pending"); payload.meta.payment.payment_url = url;
    assert.throws(() => parse(payload), (error) => {
      assert.equal(error.message.includes("secret-sentinel"), false);
      assert.equal(error.message.includes(url), false);
      return true;
    });
  }
  const payload = fixture("pending"); payload.meta.payment.expires_at = "invalid";
  assert.throws(() => parse(payload), /ISO timestamp/);
});

test("VAT variants are exclusive and incomplete payment records are rejected", () => {
  const payload = fixture("paid"); payload.data.money.vat = { rate: "15", amount: "18.26" };
  assert.throws(() => parse(payload), /one supported VAT representation/);
  const pending = fixture("pending"); delete pending.data.payment.paid_at;
  assert.throws(() => parse(pending));
});

test("paid requires matching confirmed order and populated paid timestamp; OTP flags cannot conflict", () => {
  const paid = fixture("paid");
  paid.data.payment.paid_at = null;
  assert.equal(outcome(paid).kind, "unresolved");
  paid.data.payment.paid_at = paid.data.placed_at;
  paid.data.status = "new";
  assert.equal(outcome(paid).kind, "unresolved");
  const otp = oldOrder("pending_verification", true);
  otp.meta = { requires_verification: false };
  assert.equal(outcome(otp).kind, "unresolved");
  assert.throws(() => legacy(parse(otp)));
  const unknown = oldOrder("cancelled", true);
  assert.equal(outcome(unknown).kind, "unresolved");
});

test("actual server Place compatibility boundary rejects pending and returns established OTP", async () => {
  const server = harness();
  const { placeCheckout } = server.load("src/features/checkout/api/checkout-api.server");
  const request = { destination: { kind: "saved-address", addressId: 1, cityId: 1 }, shippingMethodId: 1, expectedTotal: "100.00", buyer: { kind: "authenticated" } };
  const identity = { kind: "authenticated", bearerToken: "synthetic" };
  server.state.payload = fixture("pending");
  await assert.rejects(placeCheckout(identity, "en-SA", request), /submitted payment method/);
  server.state.payload = oldOrder("pending_verification", true);
  assert.equal((await placeCheckout(identity, "en-SA", request)).kind, "verification-required");
  assert.equal(server.calls.at(-1).body.get("payment_method"), "card");
});

test("private route does not expose a new pending branch or delete the Guest cookie; established OTP still cleans up", async () => {
  const server = harness();
  const route = server.load("src/app/api/checkout/place/route");
  const request = () => new Request("https://store.example.invalid/api/checkout/place?locale=en-SA", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: { kind: "one-time-address", address: { recipientName: "Test", recipientPhone: "0501234567", cityId: 1, district: "Test", streetDetails: "Test" } },
      shippingMethodId: 1, expectedTotal: "100.00",
      buyer: { kind: "guest", name: "Test", email: "qa@example.invalid", phone: "0501234567" },
    }),
  });
  server.state.payload = fixture("pending");
  const blocked = await route.POST(request());
  assert.equal(blocked.status, 503);
  assert.equal(server.state.deleted, 0);
  const body = await blocked.json();
  assert.equal(body.code, "service-unavailable");
  assert.equal(Object.keys(body).join(), "code");
  server.state.payload = oldOrder("pending_verification", true);
  const accepted = await route.POST(request());
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).kind, "verification-required");
  assert.equal(server.state.deleted, 1);
});
