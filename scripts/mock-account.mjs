import { mockCustomer } from "./mock-customer.mjs";
import { mockMarketProduct } from "./mock-catalogue.mjs";

const addresses = new Map();
const wishlists = new Map();
export function mockWishlistIds(request) {
 const customer = mockCustomer(request);
 if (!customer) return new Set();
 if (!wishlists.has(customer.id)) wishlists.set(customer.id, new Set([101, 102]));
 return wishlists.get(customer.id);
}
let nextId = 1000;
const meta = total => ({ current_page: 1, last_page: 1, per_page: 15, total });

export async function mockAccountRequest(request, url, context, readBody, ok, fail) {
  const path = url.pathname;
  if (!/^\/(?:addresses|wishlist)(?:\/|$)/.test(path)) return false;
  const customer = mockCustomer(request);
  if (!customer) { fail(401, "fixture-auth-required"); return true; }
  const { country, catalogue, cityRows, language } = context;
  if (path.startsWith("/wishlist")) {
    const ids = mockWishlistIds(request);
    wishlists.set(customer.id, ids);
    if (path === "/wishlist/count" && request.method === "GET") ok({ count: ids.size });
    else if (path === "/wishlist" && request.method === "GET") {
      const products = [...ids].map(id => catalogue.products.find(row => row.id === id)).filter(Boolean).map(row => ({ ...row, is_wishlist: true }));
      const unavailable = [...ids].filter(id => !products.some(row => row.id === id)).map(id => {
        const row = mockMarketProduct(id);
        return { id, slug: row.slug, name: row[language] ?? row.ar, image_url: `/images/home/${row.image}` };
      });
      ok(products, { ...meta(ids.size), unavailable });
    } else if (/^\/wishlist\/\d+$/.test(path) && ["POST", "DELETE"].includes(request.method)) {
      const id = Number(path.split("/").at(-1));
      if (!mockMarketProduct(id)) fail(404, "product-not-found");
      else { if (request.method === "POST") ids.add(id); else ids.delete(id); ok(null); }
    } else fail(405, "method-not-supported");
    return true;
  }
  const key = `${customer.id}:${country.code}`;
  if (!addresses.has(key)) {
    const city = cityRows[0];
    addresses.set(key, [{ id: ++nextId, country_code: country.code, label: "Demo home", recipient_name: "Demo customer", recipient_phone: customer.phone,
      city: { id: city.id, name: city.name, region: { id: city.region_id, name: city.name } }, district: "Demo district", street_details: "Demo street",
      is_default: true, is_serviceable: true, created_at: "2026-01-01T00:00:00Z" }]);
  }
  const rows = addresses.get(key);
  const id = Number(path.split("/")[2]);
  const row = rows.find(row => row.id === id);
  if (path === "/addresses" && request.method === "GET") ok(rows, meta(rows.length));
  else if (request.method === "DELETE" && row) { addresses.set(key, rows.filter(item => item !== row)); ok(null); }
  else if ((request.method === "POST" && path === "/addresses") || (request.method === "PUT" && row)) {
    const body = await readBody(request, "application/json");
    const city = cityRows.find(city => city.id === (body.city_id ?? row?.city.id));
    if (body.country_code !== country.code || !city) fail(422, "address-country-mismatch");
    else {
      const next = { ...row, ...body, id: row?.id ?? ++nextId, country_code: country.code,
        city: { id: city.id, name: city.name, region: { id: city.region_id, name: city.name } }, is_default: body.is_default === 1,
        is_serviceable: true, created_at: row?.created_at ?? "2026-01-01T00:00:00Z" };
      if (next.is_default) rows.forEach(row => { row.is_default = false; });
      if (row) Object.assign(row, next); else rows.push(next);
      ok(next);
    }
  } else fail(404, "address-not-found");
  return true;
}
