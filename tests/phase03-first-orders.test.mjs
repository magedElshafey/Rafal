import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = process.cwd();
function loader(stubs = {}) {
  const modules = new Map();
  function load(relative) {
    const base = path.resolve(root, relative);
    const filename = [base, `${base}.ts`].find(existsSync);
    assert.ok(filename, relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const loaded = { exports: {} }; modules.set(filename, loaded);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInThisContext(`(function(require, module, exports) { ${code}\n})`)(name => {
      if (name in stubs) return stubs[name];
      if (name.startsWith("@/")) return load(`src/${name.slice(2)}`);
      return require(name);
    }, loaded, loaded.exports);
    return loaded.exports;
  }
  return load;
}

test("auth user retains first-order eligibility only from the documented user object", () => {
  const { parseAuthUserResponse, mapAuthUser } = loader()("src/features/auth/api/parse-auth-dto");
  const user = { id: 1, first_name: "Mona", last_name: null, email: null, phone: "+966501234567", profile_complete: true, created_at: "2026-12-01" };
  const map = first_orders_discount => mapAuthUser(parseAuthUserResponse({ success: true, message: "ok", data: { ...user, first_orders_discount } }).data);
  assert.deepEqual(map({ eligible: true, percent: "10.00", remaining_orders: 3 }).firstOrdersDiscount,
    { eligible: true, percent: "10.00", remainingOrders: 3 });
  assert.equal(map({ eligible: false, percent: "10.00", remaining_orders: 0 }).firstOrdersDiscount.eligible, false);
  assert.equal(map(null).firstOrdersDiscount, null);
  assert.equal(mapAuthUser(parseAuthUserResponse({ success: true, message: "ok", data: user }).data).firstOrdersDiscount, undefined);
  assert.equal(map({ eligible: true, percent: "invalid", remaining_orders: 3 }).firstOrdersDiscount, null);
});

test("public settings expose the backend feature switch without creating eligibility", async () => {
  let data = { country: "SA", vat_rate: 15, free_shipping_enabled: false, free_shipping_threshold: null,
    gift_wrap_enabled: true, gift_wrap_fee: "0.00", max_addresses_per_user: 10,
    max_cart_item_quantity: 20, otp_resend_cooldown_seconds: 30,
    currency: { code: "SAR", symbol: "SAR", decimals: 2 },
    first_orders_discount_enabled: true, first_orders_discount_percent: "10.00", first_orders_discount_count: 3 };
  const { getPublicSettingsFromApi } = loader({
    "server-only": {},
    "@/i18n/routing": { getStoreRoute: () => ({ country: "SA" }) },
    "@/lib/api/server-api": { serverApi: { request: async () => ({ success: true, message: "ok", data }) } },
    "@/lib/api/currency-dto": { parseCurrencyDto: value => value },
  })("src/features/settings/api/public-settings-api.server");
  const enabled = await getPublicSettingsFromApi("en");
  assert.deepEqual([enabled.firstOrdersDiscountEnabled, enabled.firstOrdersDiscountPercent, enabled.firstOrdersDiscountCount], [true, 10, 3]);
  data = { ...data, first_orders_discount_enabled: false };
  assert.equal((await getPublicSettingsFromApi("en")).firstOrdersDiscountEnabled, false);
  data = { ...data, first_orders_discount_enabled: true, first_orders_discount_percent: "invalid" };
  assert.equal((await getPublicSettingsFromApi("en")).firstOrdersDiscountEnabled, undefined);
});
