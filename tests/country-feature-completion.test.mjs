import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const modules = new Map();
function load(name) {
  const file = [name + ".ts", name + ".tsx"].find(existsSync);
  if (modules.has(file)) return modules.get(file).exports;
  const mod = { exports: {} }; modules.set(file, mod);
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module: mod, exports: mod.exports, URL, Headers, AbortController, AbortSignal, setTimeout, clearTimeout,
    require: id => id.startsWith("@/") ? load("src/" + id.slice(2)) : id.startsWith(".") ? load(path.resolve(path.dirname(file), id)) : require(id),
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
  for (const locale of ["ar-SA", "en-SA", "ar-AE", "en-AE"]) for (const path of ["/blog", "/blog/gifts", "/notifications"]) {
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
  for (const phone of ["+971501234567", "+966501234567"]) assert.equal(validateContactMessage({ ...input, phone }).input.phone, phone);
  assert.equal(validateContactMessage({ ...input, phone: "+971401234567" }).ok, false);
});
