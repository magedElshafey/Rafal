import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const root = process.cwd();
function loader(stubs = {}) {
  const modules = new Map();
  function load(relative) {
    const base = path.resolve(root, relative);
    const filename = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
    assert.ok(filename, relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const loaded = { exports: {} }; modules.set(filename, loaded);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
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

test("public settings preserve market isolation and hide absent or unsafe optional fields", async () => {
  const base = { country: "AE", vat_rate: 5, free_shipping_enabled: false, free_shipping_threshold: null,
    gift_wrap_enabled: true, gift_wrap_fee: "0.00", max_addresses_per_user: 10,
    max_cart_item_quantity: 20, otp_resend_cooldown_seconds: 30,
    currency: { code: "AED", symbol: "AED", decimals: 2 } };
  let data = { ...base, return_window_days: 14, commercial_registration_number: " CR-42 ",
    vat_registration_number: "VAT-42", business_center_url: "https://verify.example/42",
    business_center_badge_url: "https://verify.example/badge.png" };
  const { getPublicSettingsFromApi } = loader({
    "server-only": {},
    "@/i18n/routing": { getStoreRoute: () => ({ country: "AE" }) },
    "@/lib/api/server-api": { serverApi: { request: async () => ({ success: true, message: "ok", data }) } },
    "@/lib/api/currency-dto": { parseCurrencyDto: value => value },
  })("src/features/settings/api/public-settings-api.server");
  const configured = await getPublicSettingsFromApi("en-ae", "AE");
  assert.deepEqual([configured.returnWindowDays, configured.commercialRegistrationNumber, configured.vatRegistrationNumber], [14, "CR-42", "VAT-42"]);
  assert.equal(configured.businessCenterUrl, "https://verify.example/42");
  assert.equal(configured.businessCenterBadgeUrl, "https://verify.example/badge.png");
  data = { ...base, gift_wrap_enabled: false, return_window_days: null, commercial_registration_number: null,
    vat_registration_number: null, business_center_url: "javascript:alert(1)", business_center_badge_url: null };
  const absent = await getPublicSettingsFromApi("en-ae", "AE");
  assert.equal(absent.giftWrapEnabled, false);
  for (const key of ["returnWindowDays", "commercialRegistrationNumber", "vatRegistrationNumber", "businessCenterUrl", "businessCenterBadgeUrl"]) assert.equal(absent[key], undefined);
  data = { ...base, country: "SA" };
  await assert.rejects(() => getPublicSettingsFromApi("en-ae", "AE"), /country does not match/);
});

test("payment logo selection excludes hidden and unavailable methods", () => {
  const { selectEnabledPaymentLogos } = loader()("src/features/checkout/utils/enabled-payment-logos");
  const methods = [
    { code: "bank_transfer" }, { code: "tap" }, { code: "cod" },
    { code: "tamara", bnpl: { available: false } }, { code: "apple_pay" },
    { code: "tabby", bnpl: { available: true } }, { code: "card" },
  ];
  assert.deepEqual(selectEnabledPaymentLogos(methods).map(method => method.code), ["card", "apple_pay", "tabby"]);
});

test("shared payment logos make no discovery request and avoid unverified card networks", async () => {
  const icons = Object.fromEntries(["ApplePayIcon", "TabbyIcon", "TamaraIcon"].map(name =>
    [name, () => React.createElement("span", { "data-icon": name })]));
  const { EnabledPaymentLogos } = loader({
    "server-only": {},
    "@/components/ui/icons/brand-icons": icons,
    "next-intl/server": { getTranslations: async ({ locale }) => key => locale === "ar" ? `AR ${key}` : `EN ${key}` },
  })("src/features/checkout/components/enabled-payment-logos");
  assert.equal(await EnabledPaymentLogos({ locale: "ar" }), null);
  const methods = [{ code: "card", label: "Card" }, { code: "tap", label: "Tap" },
    { code: "bank_transfer", label: "Bank" }, { code: "cod", label: "COD" }, { code: "apple_pay", label: "Apple Pay" }];
  const sa = renderToStaticMarkup(await EnabledPaymentLogos({ locale: "ar", methods }));
  const ae = renderToStaticMarkup(await EnabledPaymentLogos({ locale: "en-ae", methods }));
  assert.match(sa, /AR bottom.availablePaymentMethods/);
  assert.match(ae, /EN bottom.availablePaymentMethods/);
  for (const markup of [sa, ae]) {
    assert.match(markup, />Card</);
    assert.match(markup, /ApplePayIcon/);
    assert.doesNotMatch(markup, /MadaIcon|VisaIcon|Tap|Bank|COD/);
  }
});

test("trust labels follow the return window and gift wrap settings", () => {
  const { ProductTrustLabels } = loader({
    "@/i18n/navigation": { Link: ({ children, href, ...props }) => React.createElement("a", { href, ...props }, children) },
    "@/features/checkout/components/enabled-payment-logos": { EnabledPaymentLogos: () => null },
  })("src/features/products/components/product-details/product-trust-labels");
  const copy = { guarantee: "Guarantee", returns: "Returns within {days} days", returnPolicy: "Policy",
    engravedRestriction: "Engraved defect rights", giftWrap: "Gift wrapping" };
  const render = settings => renderToStaticMarkup(React.createElement(ProductTrustLabels, { settings, locale: "en", copy }));
  const enabled = render({ returnWindowDays: 14, giftWrapEnabled: true });
  assert.match(enabled, /Returns within 14 days/);
  assert.match(enabled, /Engraved defect rights/);
  assert.match(enabled, /Gift wrapping/);
  assert.match(enabled, /href="\/returns"/);
  const disabled = render({ giftWrapEnabled: false });
  assert.doesNotMatch(disabled, /Returns within|Gift wrapping|Engraved defect rights/);
  assert.match(disabled, /Guarantee/);
});

test("footer hides missing business values and links only to the configured verifier", () => {
  const FooterBottom = loader({
    "@/components/ui/container": { Container: ({ children }) => React.createElement("div", null, children) },
    "@/components/ui/app-image": { AppImage: ({ src, alt }) => React.createElement("img", { src, alt }) },
  })("src/components/shell/storefront/footer/footer-bottom/FooterBottom").default;
  const props = { copyright: "Copyright", paymentMethods: "Methods", paymentLogos: null,
    registrationLabel: "CR", vatLabel: "VAT", verificationLabel: "Verify" };
  const render = settings => renderToStaticMarkup(React.createElement(FooterBottom, { ...props, settings }));
  assert.doesNotMatch(render(null), /CR:|VAT:|Verify|<img/);
  const configured = render({ commercialRegistrationNumber: "123", vatRegistrationNumber: "456",
    businessCenterUrl: "https://verify.example/123", businessCenterBadgeUrl: "https://verify.example/badge.png" });
  assert.match(configured, /CR:/);
  assert.match(configured, /VAT:/);
  assert.match(configured, /href="https:\/\/verify.example\/123"/);
  assert.match(configured, /src="https:\/\/verify.example\/badge.png"/);
});

test("Phase 05 AR and EN copy has the same trust and footer keys", () => {
  for (const locale of ["ar", "en"]) {
    const messages = JSON.parse(readFileSync(path.join(root, `src/messages/${locale}/common.json`), "utf8"));
    for (const key of ["guarantee", "returns", "returnPolicy", "engravedRestriction", "giftWrap"]) assert.ok(messages.productDetails.trust[key]);
    for (const key of ["registration", "vat", "verification", "availablePaymentMethods"]) assert.ok(messages.footer.bottom[key]);
    assert.match(messages.productDetails.trust.returns, /\{days\}/);
  }
});

test("returns trust link targets the registered localized policy route", () => {
  const { staticPageRegistry } = loader()("src/features/static-pages/static-page-registry");
  assert.equal(staticPageRegistry.returns.route, "/returns");
  assert.equal(staticPageRegistry.returns.backendSlug, "return-policy");
  const route = readFileSync(path.join(root, "src/app/[locale]/(storefront)/(static-pages)/returns/page.tsx"), "utf8");
  assert.match(route, /StaticPageRoute pageKey="returns"/);
});

test("About Us still reads its existing API endpoint and maps localized content", async () => {
  const requests = [];
  const { getAboutUsData } = loader({
    "server-only": {},
    "@/features/about/api/parse-about-us-dto": { parseAboutUsDto: value => value },
    "@/features/about/api/about-us-mappers": { mapAboutUsDto: (dto, locale) => ({ title: dto.data.hero_title, locale }) },
    "@/lib/api/server-api": { serverApi: { request: async input => { requests.push(input); return { success: true, data: { hero_title: "Rafal" } }; } } },
    "@/lib/api/api-error": { ApiError: Error },
  })("src/features/about/api/get-about-us-data");
  assert.deepEqual(await getAboutUsData("en-ae"), { title: "Rafal", locale: "en-ae" });
  assert.equal(requests[0].path, "/about-us");
  assert.equal(requests[0].headers["Accept-Language"], "en-ae");
});
