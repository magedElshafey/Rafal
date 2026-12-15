import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const modules = new Map();
function load(name, stubs = {}) {
  const file = [name + ".ts", name + ".tsx"].find(existsSync);
  if (modules.has(file)) return modules.get(file).exports;
  const mod = { exports: {} }; modules.set(file, mod);
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module: mod, exports: mod.exports, URL, URLSearchParams, Headers, process: { env: { RAFAL_MULTI_COUNTRY: "1" } }, AbortController, AbortSignal, setTimeout, clearTimeout,
    require: id => id in stubs ? stubs[id] : id.startsWith("@/") ? load("src/" + id.slice(2)) : id.startsWith(".") ? load(path.resolve(path.dirname(file), id)) : require(id),
  });
  return mod.exports;
}
const { backendRequest } = load("src/lib/api/backend-request");
const { isCatalogueRoute } = load("src/lib/catalogue-scope");
test("approved country routes open while deletion remains closed", () => {
  for (const route of ["/blog", "/blog/gifts", "/about-us", "/about", "/contact", "/offers", "/notifications", "/account/settings", "/account/loyalty", "/affiliate"]) assert.equal(isCatalogueRoute(route), true, route);
  for (const route of ["/account/delete"]) assert.equal(isCatalogueRoute(route), false, route);
});
test("Blog and inbox requests retain the selected country", () => {
  for (const locale of ["ar-SA", "en-SA", "ar-AE", "en-AE", "ar-KW", "en-KW", "en-JO"]) for (const path of ["/blog", "/blog/gifts", "/notifications"]) {
    const request = backendRequest(locale, { path, headers: { "X-Country-Code": "ZZ" } }, undefined, true);
    assert.equal(request.headers.get("Accept-Language"), locale.slice(0, 2));
    assert.equal(request.headers.has("X-Country-Code"), false);
    assert.equal(request.headers.get("X-Country"), locale.slice(-2));
  }
});
test("country content and order operations preserve the active country and no-store", () => {
  for (const country of ["SA", "AE"]) for (const [path, method] of [["/offers", "GET"], ["/about-us", "GET"], ["/contact-messages", "POST"], ["/orders/RF-100/cancel", "POST"], ["/orders/RF-100/return-request", "GET"], ["/orders/RF-100/return-request", "POST"], ["/products/1/reviews", "POST"]]) {
    const request = backendRequest(`en-${country}`, { path, method }, undefined, true);
    assert.equal(request.headers.get("X-Country"), country);
    assert.equal(request.cache, "no-store");
  }
  for (const path of ["/loyalty", "/affiliate/dashboard"]) assert.equal(backendRequest("en-AE", { path }, undefined, true).headers.get("X-Country"), "AE");
  assert.throws(() => backendRequest("en-AE", { path: "/cart" }, undefined, false));
});
const { parseAddressSuggestion, parseCityViewport } = load("src/features/addresses/api/address-geocoding.client");
test("UAE map suggestions and viewports require UAE administrative evidence", () => {
  const value = { address: { country_code: "ae", city: "Dubai", state: "Dubai", road: "Test street" } };
  assert.equal(parseAddressSuggestion(value, "AE").countryStatus, "emirati");
  assert.equal(parseAddressSuggestion(value, "SA").countryStatus, "outside");
  assert.equal(parseAddressSuggestion({ address: {} }, "AE").countryStatus, "unknown");
  const row = { ...value, class: "place", type: "city", lat: "25.2", lon: "55.3" };
  const city = { id: 101, name: "Dubai", regionName: "Dubai" };
  assert.equal(parseCityViewport([row], city, "AE").center.lat, 25.2);
  assert.equal(parseCityViewport([row], city, "SA"), null);
  assert.equal(parseCityViewport([{ ...row, address: { ...value.address, country_code: "sa" } }], city, "AE"), null);
});
test("contact accepts international UAE and Saudi phones without changing identity", () => {
  const { validateContactMessage } = load("src/features/contact/utils/contact-message-contract");
  const input = { name: "Customer", email: "customer@example.test", subject: "Question", message: "Message" };
  for (const phone of ["+971501234567", "+966501234567", "+96551234567"]) assert.equal(validateContactMessage({ ...input, phone }).input.phone, phone);
  assert.equal(validateContactMessage({ ...input, phone: "+971401234567" }).ok, false);
});

test("historical KWD amounts keep all digits when browsing Saudi Arabia", () => {
  const { formatOrderMoney } = load("src/features/orders/utils/order-formatters");
  const formatted = formatOrderMoney("en-SA", "9007199254740993.010", "KWD");
  assert.match(formatted, /9007199254740993\.010/);
  assert.match(formatted, /KWD/);
});

test("catalogue display uses the backend symbol and exact KWD amount", () => {
  const { catalogueMoneyFormatter } = load("src/features/products/utils/catalogue-money");
  const formatter = catalogueMoneyFormatter("en-KW", "KWD", { code: "KWD", symbol: "KD", decimals: 3 });
  const label = formatter.format("9007199254740993.250");
  assert.match(label, /9007199254740993\.250/);
  assert.match(label, /KD/);
});

test("delivery dial metadata constrains new numbers while verified identity stays international", () => {
  const { normalizeDeliveryMobile, normalizeStoreMobile } = load("src/lib/phone/store-mobile");
  assert.equal(normalizeStoreMobile("+96551234567", "SA"), "+96551234567");
  assert.equal(normalizeDeliveryMobile("+96551234567", "+966"), null);
  for (const phone of ["0096551234567", "51234567"]) assert.equal(normalizeDeliveryMobile(phone, "+965"), "+96551234567");
  assert.equal(normalizeDeliveryMobile("0501234567", "+966"), "+966501234567");
  assert.equal(normalizeDeliveryMobile("51234567", ""), null);
});

test("server directory shortcut and feature calls reject conflicting overrides before transport", async () => {
  const requests = [];
  const { serverApi } = load("src/lib/api/server-api", {
    "@/config/server-env": { serverEnv: { apiBaseUrl: new URL("https://example.test") } },
    "./http-client": { createHttpClient: () => ({ request: async config => {
      requests.push(config);
      return { success: true, data: [{ code: "KW", locales: ["ar"] }] };
    } }) },
  });
  for (const path of ["/countries", "/regions"]) {
    await assert.rejects(serverApi.request({ locale: "en-KW", country: "AE", path }), /Invalid store request context/);
  }
  assert.equal(requests.length, 0);
  await assert.rejects(serverApi.request({ locale: "en-KW", country: "KW", path: "/regions" }), /unavailable/);
  assert.deepEqual(requests.map(r => [r.path, r.headers.get("X-Country"), r.headers.get("Accept-Language")]), [["/countries", "KW", "en"]]);
});

test("alternates use directory languages while preserving the current canonical", async () => {
  const { getLocalizedAlternates } = load("src/lib/seo/alternates", {
    "@/features/location/api/store-directory": { storeDirectoryEnabled: true, resolveStoreContext: async () => ({ store: { languages: ["ar"] } }) },
  });
  const result = await getLocalizedAlternates("ar-KW", "/blog");
  assert.equal(result.canonical, "/kw-ar/blog");
  assert.deepEqual(Object.entries(result.languages), [["ar-KW", "/kw-ar/blog"]]);
});

test("catalogue price bounds are committed together without rounding KWD or dropping zero", () => {
  const { parseCataloguePriceRange: parse, parseCatalogueListingSearchParams: parseUrl, updateCatalogueListingSearchParams: update } = load("src/features/products/utils/catalogue-listing-search-params");
  for (const [min, max] of [["300", "100"], ["-1", ""], ["", "NaN"], ["1.2.3", "2"]]) {
    assert.equal(parse(min, max), null);
    const { filters } = parseUrl(new URLSearchParams({ min_price: min, max_price: max, on_discount: "true" }));
    assert.equal(filters.minPrice, undefined);
    assert.equal(filters.maxPrice, undefined);
    assert.equal(filters.onDiscount, true);
  }
  assert.equal(parse("9007199254740992.002", "9007199254740992.001"), null);
  assert.equal(parse("", "Infinity"), null);
  for (const [min, max, lower, upper] of [["0", "0", "0", "0"], ["", "9.875", undefined, "9.875"], ["0.001", "", "0.001", undefined], ["1.230", "1.23", "1.230", "1.23"]]) {
    const context = new URLSearchParams("search=gift&sort=price_desc&on_discount=true&extra=1");
    const applied = update(context, parse(min, max));
    assert.equal(parseUrl(applied).filters.minPrice, lower);
    assert.equal(parseUrl(applied).filters.maxPrice, upper);
    assert.equal(update(applied, { minPrice: undefined, maxPrice: undefined }).toString(), context.toString());
    assert.equal(parse(min, max).minPrice, lower);
    assert.equal(parse(min, max).maxPrice, upper);
  }
});
