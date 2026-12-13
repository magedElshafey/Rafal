import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function actionHarness(itemsCount = 2, cities = [{ id: 7 }]) {
  const writes = [];
  const clears = [];
  const jar = { set: (...args) => writes.push(args), delete: name => writes.push(["delete", name]) };
  const source = readFileSync("src/features/location/actions/store-preference.ts", "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  const routing = {
    getStoreLocale: (country, language) => ["SA", "AE", "KW"].includes(country) ? `${language}-${country}` : undefined,
    getStoreRoute: locale => ({ country: locale.slice(-2) }), mainStoreCode: "SA", routing: { locales: ["en-SA", "en-AE"] },
  };
  vm.runInNewContext(code, {
    module: loaded, exports: loaded.exports, process: { env: { NODE_ENV: "test" } },
    require: name => ({
      "next/headers": { cookies: async () => jar },
      "next-intl": { hasLocale: (locales, locale) => locales.includes(locale) },
      "@/i18n/routing": routing,
      "@/features/cart/api/cart-api.server": { getCartDto: async () => ({ data: { country_code: "SA", items_count: itemsCount } }) },
      "@/features/cart/server/cart-auth-context": { resolveCartTransportIdentity: async () => ({ kind: "guest", token: "shared" }) },
      "@/features/cart/server/cart-boundary": { clearCurrentCart: async locale => { clears.push(locale); return { ok: true }; } },
      "../api/store-directory": { storeDirectoryEnabled: true, getStoreDirectory: async () => [{ code: "AE", languages: ["en"] }, { code: "KW", languages: ["en"] }], getStoreCities: async () => cities },
      "../constants": { GUEST_CITY_COOKIE_NAME: "rafal_city" },
    })[name],
  });
  return { save: loaded.exports.saveStorePreference, writes, clears };
}

test("direct AE navigation asks before clearing an SA cart and cancellation preserves it", async () => {
  const h = actionHarness();
  const result = await h.save("AE", "en", 7, "en-AE", false);
  assert.equal(result.kind, "confirmation-required");
  assert.equal(result.cartCountry, "SA");
  assert.equal(h.clears.length, 0);
  assert.equal(h.writes.length, 0);
  assert.equal((await h.save("AE", "en", 7, "en-AE", true)).kind, "saved");
  assert.deepEqual(h.clears, ["en-SA"]);
});

test("an empty cart switches without DELETE or a destructive confirmation", async () => {
  const h = actionHarness(0);
  assert.equal((await h.save("AE", "en", 7, "en-SA", false)).kind, "saved");
  assert.equal(h.clears.length, 0);
});

test("a store with no cities allows browsing and still confirms a populated cart", async () => {
  const h = actionHarness(1, []);
  assert.equal((await h.save("KW", "en", null, "en-SA", false)).kind, "confirmation-required");
  assert.equal(h.writes.length, 0);
  assert.equal((await h.save("KW", "en", null, "en-SA", true)).kind, "saved");
  assert.deepEqual(h.clears, ["en-SA"]);
  assert.equal((await actionHarness().save("KW", "en", null, "en-SA", true)).kind, "failed");
});
