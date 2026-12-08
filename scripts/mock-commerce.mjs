import { createMockCatalogue } from "./mock-catalogue.mjs";
import { mockCustomer } from "./mock-customer.mjs";

const carts = new Map();
let sequence = 0;
const emptyGift = () => ({ is_gift: false, is_anonymous: false, gift_message: null, gift_wrap: false, recipient: null });
const amount = cents => (cents / 100).toFixed(2);
const cents = value => Math.round(Number(value) * 100);

export async function mockCommerceRequest(request, url, context, readBody, ok, fail) {
  if (!/^\/cart(?:\/|$)/.test(url.pathname)) return false;
  const { country, cityRows, city } = context;
  let { catalogue } = context;
  const customer = mockCustomer(request);
  const token = request.headers["x-cart-token"];
  if (request.headers.authorization && !customer) { fail(401, "fixture-auth-required"); return true; }
  if (token && !new RegExp(`^rafal-local-cart-${country.code}-\\d+$`).test(token)) { fail(422, "cart-country-mismatch"); return true; }
  let key = customer ? `${country.code}:customer:${customer.id}` : token;
  const method = request.method;
  const path = url.pathname;
  const mutation = method !== "GET";
  if (!key && mutation && path !== "/cart/items") { fail(422, "cart-session-required"); return true; }
  if (!key && mutation) key = `rafal-local-cart-${country.code}-${++sequence}`;
  const state = carts.get(key) ?? { lines: [], gift: emptyGift(), coupon: null };
  const body = mutation && !["DELETE"].includes(method) && path !== "/cart/merge"
    ? await readBody(request, "application/json") : {};
  if (body.city_id && !cityRows.some(({ id }) => id === body.city_id)) { fail(422, "city-country-mismatch"); return true; }
  const selectedCity = body.recipient?.city_id ?? body.city_id ?? state.gift.recipient?.city?.id ?? city?.id;
  if (selectedCity) catalogue = createMockCatalogue(context.countries, country, context.language, selectedCity);
  if (path === "/cart/items" && method === "POST") {
    const product = catalogue.products.find(row => row.variants.some(variant => variant.id === body.product_variant_id));
    if (!product || !Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 10 || !body.city_id) { fail(422, "invalid-cart-item"); return true; }
    if (product.is_personalizable && (!body.personalization_text?.trim() || body.personalization_text.length > 15)) { fail(422, "invalid-personalization"); return true; }
    const existing = state.lines.find(line => line.variantId === body.product_variant_id && line.text === (body.personalization_text ?? null));
    if (existing && existing.quantity + body.quantity > 10) { fail(422, "quantity-unavailable"); return true; }
    if (existing) existing.quantity += body.quantity;
    else state.lines.push({ id: ++sequence, variantId: body.product_variant_id, quantity: body.quantity, text: body.personalization_text ?? null, language: body.personalization_language ?? null });
  } else if (/^\/cart\/items\/\d+$/.test(path) && ["PATCH", "DELETE"].includes(method)) {
    const line = state.lines.find(row => row.id === Number(path.split("/").at(-1)));
    if (!line) { fail(404, "cart-item-not-found"); return true; }
    if (method === "DELETE") state.lines = state.lines.filter(row => row !== line);
    else if (Number.isInteger(body.quantity) && body.quantity > 0 && body.quantity <= 10) line.quantity = body.quantity;
    else { fail(422, "quantity-unavailable"); return true; }
  } else if (path === "/cart" && method === "DELETE") { state.lines = []; state.gift = emptyGift(); state.coupon = null; }
  else if (path === "/cart/gift" && method === "PUT") {
    const recipientCity = cityRows.find(row => row.id === body.recipient?.city_id);
    if (body.is_gift && !recipientCity) { fail(422, "city-country-mismatch"); return true; }
    state.gift = { is_gift: body.is_gift === true, is_anonymous: body.is_anonymous === true,
      gift_wrap: body.gift_wrap === true, gift_message: body.gift_message ?? null,
      recipient: body.is_gift ? { ...body.recipient, city: { id: recipientCity.id, name: recipientCity.name } } : null };
  } else if (path === "/cart/coupon" && method === "POST") {
    if (body.code !== `DEMO-${country.code}`) { fail(422, "coupon-unavailable"); return true; }
    state.coupon = body.code;
  } else if (path === "/cart/coupon" && method === "DELETE") state.coupon = null;
  else if (path === "/cart/merge" && method === "POST" && customer) {
    // Deterministic same-country merge fixture; the real merge remains backend-owned.
    const guest = carts.get(token);
    if (guest) { state.lines.push(...guest.lines); carts.delete(token); }
  } else if (!(path === "/cart" && method === "GET")) { fail(405, "method-not-supported"); return true; }
  if (key) carts.set(key, state);
  const destination = state.gift.recipient?.city ?? cityRows.find(row => row.id === selectedCity);
  const items = state.lines.map(line => {
    const product = catalogue.products.find(row => row.variants.some(variant => variant.id === line.variantId));
    if (!product) return null;
    const variant = product.variants.find(row => row.id === line.variantId);
    const regular = cents(variant.effective_price_incl_vat);
    const price = cents(variant.discounted_price_incl_vat ?? variant.effective_price_incl_vat);
    const fee = line.text ? cents(product.personalization_fee) * line.quantity : 0;
    return { id: line.id, quantity: line.quantity, personalization: line.text ? { text: line.text, language: line.language } : null,
      stock: { status: "ok", available: 10 }, ...(destination ? { availability: { city_id: destination.id, available: 10, in_stock: true } } : {}),
      product: { id: product.id, name: product.name, slug: product.slug, image: product.images[0] ?? null, personalizable: product.is_personalizable },
      variant: { id: variant.id, sku: variant.sku, attributes: variant.attributes },
      unit_regular_price: amount(regular), unit_price: amount(price), discount_active: price < regular,
      discount_per_unit: amount(regular - price), line_subtotal: amount(price * line.quantity), personalization_fee: amount(fee), line_total: amount(price * line.quantity + fee) };
  });
  if (items.some(item => !item)) { fail(409, "cart-product-unavailable"); return true; }
  const sum = key => items.reduce((total, item) => total + cents(item[key]), 0);
  const subtotal = sum("line_subtotal"), fee = sum("personalization_fee"), wrap = state.gift.gift_wrap ? 1500 : 0;
  const discount = state.coupon ? Math.min(1000, subtotal) : 0;
  const total = subtotal + fee + wrap - discount;
  const count = items.reduce((total, item) => total + item.quantity, 0);
  ok({ ...(!customer && key ? { token: key } : {}), ...(destination ? { city: { id: destination.id, name: destination.name } } : {}),
    items, items_count: count, lines_count: items.length, gift: state.gift,
    coupon: state.coupon ? { code: state.coupon, applied: true, type: "fixed", name: "Demo coupon", discount: amount(discount) } : null,
    totals: { lines: items, items_count: count, lines_count: items.length, subtotal: amount(subtotal), product_discount_total: amount(items.reduce((n, item) => n + cents(item.discount_per_unit) * item.quantity, 0)),
      personalization_total: amount(fee), coupon_discount: amount(discount), gift_wrap_fee: amount(wrap), shipping_fee: null,
      free_shipping: { enabled: false, threshold: null, qualifies: false, remaining: null }, total: amount(total),
      vat: { rate: String(country.vat_rate), included_amount: amount(Math.round(total * country.vat_rate / (100 + country.vat_rate))) }, currency: country.currency } });
  return true;
}
