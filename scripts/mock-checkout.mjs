import { mockCustomer } from "./mock-customer.mjs";
import { mockCommerceRequest } from "./mock-commerce.mjs";
import { mockAccountRequest } from "./mock-account.mjs";

const orders = new Map();
let sequence = 20000;
const timestamp = "2026-12-08T10:00:00Z";
const money = n => n.toFixed(2);

export async function mockCheckoutRequest(request, url, context, readBody, ok, fail) {
  const path = url.pathname;
  if (!path.startsWith("/checkout/")) return false;
  const customer = mockCustomer(request);
  const { country, cityRows } = context;
  if (request.headers.authorization && !customer) { fail(401, "fixture-auth-required"); return true; }
  if (!customer && !request.headers["x-cart-token"]) { fail(401, "cart-session-required"); return true; }
  const methods = { card: { label: context.language === "ar" ? "بطاقة ائتمانية" : "Credit card", icon: "card" }, apple_pay: { label: "Apple Pay", icon: "apple_pay" } };
  if (path === "/checkout/payment-methods" && request.method === "GET") { ok(methods); return true; }
  if (!["/checkout/quote", "/checkout/place"].includes(path) || request.method !== "POST") { fail(405, "method-not-supported"); return true; }
  const form = await readBody(request, "multipart/form-data");
  if (form.get("use_points") === "1" && (country.code !== "SA" || !customer)) { fail(422, "loyalty-unavailable"); return true; }
  const city = cityRows.find(city => city.id === Number(form.get("city_id") ?? form.get("address[city_id]")));
  if (!city) { fail(422, "city-country-mismatch"); return true; }
  let address;
  if (form.has("address_id")) {
    let rows;
    await mockAccountRequest({ ...request, headers: request.headers, method: "GET" }, new URL("http://local/addresses"), context, readBody, data => { rows = data; }, fail);
    address = rows?.find(row => row.id === Number(form.get("address_id")) && row.city.id === city.id);
    if (!address) { fail(422, "address-country-mismatch"); return true; }
  } else {
    address = { recipient_name: form.get("address[recipient_name]"), recipient_phone: form.get("address[recipient_phone]"), district: form.get("address[district]"), street_details: form.get("address[street_details]") };
    if (Object.values(address).some(value => !value)) { fail(422, "address-required"); return true; }
  }
  let cart, failed = false;
  await mockCommerceRequest({ headers: request.headers, method: "GET" }, new URL(`http://local/cart?city_id=${city.id}`), { ...context, city }, readBody,
    data => { cart = data; }, (...args) => { failed = true; fail(...args); });
  if (failed) return true;
  if (!cart?.items.length) { fail(422, "cart-empty"); return true; }
  const shippingId = country.code === "SA" ? 1 : 101;
  if (form.has("shipping_method_id") && Number(form.get("shipping_method_id")) !== shippingId) { fail(422, "shipping-method-unavailable"); return true; }
  const total = money(Number(cart.totals.total) + 25);
  const vat = money(Number(total) * country.vat_rate / (100 + country.vat_rate));
  const totals = { ...cart.totals, shipping_fee: "25.00", total, amount_due: total,
    vat: { rate: String(country.vat_rate), amount: vat },
    ...(customer && country.code === "SA" ? { loyalty: { available: 0, usable: 0, points_used: 0, amount_applied: "0.00", amount_due: total, disabled_reason: "no-points" } } : {}) };
  if (path === "/checkout/quote") {
    ok({ totals, shipping_options: [{ id: shippingId, code: "standard", name: "Demo standard delivery", eta_label: "3–5", price: "25.00", fee: "25.00", is_free: false, is_pickup: false }],
      fulfillable: true, warehouse: { id: city.id, name: city.name }, unavailable_lines: [], coupon: cart.coupon ? { code: cart.coupon.code, valid: true, reason: null } : null,
      location: { in_coverage: true, city: { id: city.id, name: city.name } } });
    return true;
  }
  if (!methods[form.get("payment_method") ?? "card"]) { fail(422, "payment-method-unavailable"); return true; }
  if (process.env.RAFAL_MOCK_CHECKOUT_RESULT === "failed" || process.env.RAFAL_MOCK_CHECKOUT_RESULT === "cancelled") {
    fail(422, `synthetic-payment-${process.env.RAFAL_MOCK_CHECKOUT_RESULT}`); return true;
  }
  const id = ++sequence;
  const order = { id, country_code: country.code, order_number: `RF-${id}`, display_number: `#RF-${id}`, status: "confirmed", customer_status: "confirmed", requires_verification: false,
    placed_at: timestamp, items: cart.items.map(line => ({ id: line.id, product_id: line.product.id, product_name: line.product.name, variant_sku: line.variant.sku, variant_attributes: line.variant.attributes,
      quantity: line.quantity, unit_price: line.unit_price, discount_amount: "0.00", line_total: line.line_total })), gift: cart.gift,
    shipping_address: { ...address, city: { id: city.id, name: city.name } }, shipping_method: { id: shippingId, code: "standard", name: "Demo standard delivery" },
    money: { subtotal: totals.subtotal, discount_total: totals.coupon_discount, shipping_fee: totals.shipping_fee, personalization_total: totals.personalization_total,
      gift_wrap_fee: totals.gift_wrap_fee, vat_amount: vat, total, currency: country.currency },
    payment: { method: form.get("payment_method") ?? "card", status: "paid", paid_at: timestamp }, verification_expires_at: null,
    timeline: [{ step: "Confirmed", reached: true }], can_cancel: false, can_reorder: false, can_request_return: false };
  orders.set(order.order_number, { customerId: customer?.id ?? null, phone: form.get("guest[phone]"), email: form.get("guest[email]"), order });
  await mockCommerceRequest({ headers: request.headers, method: "DELETE" }, new URL("http://local/cart"), context, readBody, () => {}, () => {});
  ok(order);
  return true;
}

export function fixtureOrders(customerId) {
  for (const [index, code, currency] of [[0, "SA", "SAR"], [1, "AE", "AED"]]) {
    const number = `RF-${customerId * 10 + index}`;
    if (!orders.has(number)) orders.set(number, { customerId, order: {
      id: customerId * 10 + index, order_number: number, display_number: `#${number}`, country_code: code,
      status: "delivered", customer_status: "completed", requires_verification: false, placed_at: timestamp,
      items: [], gift: null, shipping_address: { recipient_name: "Demo customer", recipient_phone: "+966501234567", city: null, district: "Demo district", street_details: "Demo street" },
      shipping_method: null, money: { total: index ? "177.50" : "181.00", currency },
      payment: { method: "card", status: "paid", paid_at: timestamp }, verification_expires_at: null, timeline: [], can_cancel: false, can_reorder: false, can_request_return: false,
    } });
  }
  return [...orders.values()].filter(row => row.customerId === customerId).map(row => row.order);
}

export async function mockOrdersRequest(request, url, { country, language }, ok, fail, readBody) {
  if (!/^\/orders(?:\/|$)/.test(url.pathname)) return false;
  if (url.pathname === "/orders/lookup" && request.method === "POST") {
    const form = await readBody(request, "multipart/form-data");
    const saved = orders.get(form.get("order_number"));
    if (saved && saved.customerId === null && saved.order.country_code === country.code &&
      ((saved.phone && saved.phone === form.get("phone")) || (saved.email && saved.email === form.get("email")))) ok(saved.order);
    else fail(404, "order-not-found");
    return true;
  }
  const customer = mockCustomer(request);
  if (!customer) { fail(401, "fixture-auth-required"); return true; }
  const own = fixtureOrders(customer.id);
  if (request.method !== "GET") { fail(405, "method-not-supported"); return true; }
  if (url.pathname === "/orders/countries") ok(["SA", "AE"].map(code => ({ code,
    name: language === "ar" ? (code === "SA" ? "السعودية" : "الإمارات") : (code === "SA" ? "Saudi Arabia" : "United Arab Emirates"),
    count: own.filter(order => order.country_code === code).length })));
  else if (url.pathname === "/orders") {
    const selected = url.searchParams.get("country_code") ?? country.code;
    const statuses = url.searchParams.getAll("status[]");
    const filtered = own.filter(order => order.country_code === selected && (!statuses.length || statuses.includes(order.customer_status)));
    ok(filtered.map(order => ({ ...order, status_label: order.customer_status, total: order.money.total, currency: order.money.currency,
      items_count: order.items.length, first_item: { name: order.items[0]?.product_name ?? "Demo order", image_url: null } })),
    { current_page: 1, last_page: 1, per_page: 15, total: filtered.length });
  } else {
    const order = own.find(order => url.pathname === `/orders/${order.order_number}`);
    if (order) ok(order); else fail(404, "order-not-found");
  }
  return true;
}
