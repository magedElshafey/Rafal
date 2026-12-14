import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function actionHarness(itemsCount = 2, cities = [{ id: 7 }]) {
  const writes = [];
  const clears = [];
  const retired = [];
  const state = {
    identity: { kind: "guest", token: "shared" },
    response: { success: true, data: { country_code: "SA", items_count: itemsCount,
      lines_count: itemsCount ? 1 : 0, items: itemsCount ? [{}] : [],
      totals: { items_count: itemsCount, lines_count: itemsCount ? 1 : 0 } } },
  };
  const jar = { set: (...args) => writes.push(args), delete: name => writes.push(["delete", name]) };
  const source = readFileSync("src/features/location/actions/store-preference.ts", "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  const routing = {
    getStoreLocale: (country, language) => ["SA", "AE", "KW"].includes(country) ? `${language}-${country}` : undefined,
    getStoreRoute: locale => ({ country: locale.slice(-2) }), mainStoreCode: "SA", routing: { locales: ["en-SA", "en-AE", "en-KW"] },
  };
  vm.runInNewContext(code, {
    module: loaded, exports: loaded.exports, process: { env: { NODE_ENV: "test" } },
    require: name => ({
      "next/headers": { cookies: async () => jar },
      "next-intl": { hasLocale: (locales, locale) => locales.includes(locale) },
      "@/i18n/routing": routing,
      "@/features/cart/api/cart-api.server": { getCartDto: async (identity, locale, city, allowOtherCountry) => {
        assert.equal(allowOtherCountry, true);
        assert.equal(city, undefined);
        if (state.readError) throw state.readError;
        if (state.nextIdentity) state.identity = state.nextIdentity;
        return state.response;
      } },
      "@/features/cart/server/cart-auth-context": { resolveCartTransportIdentity: async () => state.identity },
      "@/features/cart/server/guest-cart-session": { deleteGuestCartToken: async (origin, retirement) => {
        if (state.cleanupError) throw state.cleanupError;
        retired.push([origin, retirement.destination, retirement.token]);
      } },
      "@/features/cart/server/cart-boundary": { clearCurrentCart: async locale => { clears.push(locale); return { ok: true }; } },
      "../api/store-directory": { storeDirectoryEnabled: true, getStoreDirectory: async () => [{ code: "AE", languages: ["en"] }, { code: "KW", languages: ["en"] }], getStoreCities: async () => cities },
      "../constants": { GUEST_CITY_COOKIE_NAME: "rafal_city" },
    })[name],
  });
  return { save: loaded.exports.saveStorePreference, writes, clears, retired, state };
}

test("direct AE navigation asks before clearing an SA cart and cancellation preserves it", async () => {
  const h = actionHarness();
  const result = await h.save("AE", "en", 7, "en-AE", false);
  assert.equal(result.kind, "confirmation-required");
  assert.equal(result.cartCountry, "SA");
  assert.equal(h.clears.length, 0);
  assert.equal(h.writes.length, 0);
  assert.equal(h.retired.length, 0);
  assert.equal((await h.save("AE", "en", 7, "en-AE", true)).kind, "saved");
  assert.deepEqual(h.clears, ["en-SA"]);
  assert.equal(h.retired.length, 0);
});

test("an empty cart switches without DELETE or a destructive confirmation", async () => {
  const h = actionHarness(0);
  assert.equal((await h.save("AE", "en", 7, "en-SA", false)).kind, "saved");
  assert.equal(h.clears.length, 0);
  assert.deepEqual(h.retired, [["SA", "AE", "shared"]]);
});

test("reconfirming Kuwait retires the empty UAE identity based on returned ownership", async () => {
  const h = actionHarness(0);
  h.state.response.data.country_code = "AE";
  assert.equal((await h.save("KW", "en", 7, "en-KW", false)).kind, "saved");
  assert.deepEqual(h.retired, [["KW", "KW", "shared"]]);
  assert.equal(h.clears.length, 0);
});

test("fresh guests, same-country guests and authenticated customers keep their identity", async () => {
  for (const [owner, identity] of [["SA", { kind: "guest", token: null }], ["AE", { kind: "guest", token: "shared" }], ["SA", { kind: "authenticated", bearerToken: "customer" }]]) {
    const h = actionHarness(0);
    h.state.response.data.country_code = owner;
    h.state.identity = identity;
    assert.equal((await h.save("AE", "en", 7, "en-SA", false)).kind, "saved");
    assert.equal(h.retired.length + h.clears.length, 0);
  }
});

test("failed reads, conflicting evidence, changed identities and failed cleanup never save the switch", async () => {
  for (const change of [
    s => { s.readError = new Error("read failed"); },
    s => { s.response.success = false; },
    s => { s.response.data.lines_count = 1; },
    s => { s.response.data.items.push({}); },
    s => { s.response.data.totals.items_count = 1; },
    s => { s.response.data.totals.lines_count = 1; },
    s => { s.response.data.token = "rotated"; },
    s => { s.nextIdentity = { kind: "guest", token: "replacement" }; },
    s => { s.nextIdentity = { kind: "authenticated", bearerToken: "customer" }; },
    s => { s.cleanupError = new Error("cleanup failed"); },
  ]) {
    const h = actionHarness(0);
    change(h.state);
    const save = h.save("KW", "en", 7, "en-SA", false);
    if (h.state.readError || h.state.cleanupError) await assert.rejects(save, h.state.readError ?? h.state.cleanupError);
    else assert.equal((await save).kind, "failed");
    assert.equal(h.retired.length + h.clears.length + h.writes.length, 0);
  }
});

test("a store with no cities allows browsing and still confirms a populated cart", async () => {
  const h = actionHarness(1, []);
  assert.equal((await h.save("KW", "en", null, "en-SA", false)).kind, "confirmation-required");
  assert.equal(h.writes.length, 0);
  assert.equal((await h.save("KW", "en", null, "en-SA", true)).kind, "saved");
  assert.deepEqual(h.clears, ["en-SA"]);
  assert.equal((await actionHarness().save("KW", "en", null, "en-SA", true)).kind, "failed");
});
