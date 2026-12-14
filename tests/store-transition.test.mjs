import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const code = ts.transpileModule(readFileSync("src/features/location/components/store-location-picker.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function picker(country = "KW", language = "en") {
  const slots = [];
  let cursor = 0;
  const state = { calls: [], routes: [], result: { kind: "saved" }, switching: false };
  const location = { href: "/sa-en/products", search: "" };
  const messages = JSON.parse(readFileSync(`src/messages/${language}/common.json`, "utf8")).storePicker;
  const mocks = {
    react: {
      useRef(value) { return slots[cursor++] ??= { current: value }; },
      useState(value) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = value;
        return [slots[i], next => { slots[i] = next; }];
      },
      useTransition: () => [state.switching, run => { state.switching = true; run(); }],
    },
    "react/jsx-runtime": require("react/jsx-runtime"),
    "next-intl": { useTranslations: () => (key, params) => messages[key].replace("{country}", params?.country) },
    "@tanstack/react-query": { useQuery: () => ({ data: [] }) },
    "@/i18n/routing": { getStoreRoute: () => ({ country: "SA", language }), getStoreLocale: code => `${language}-${code}` },
    "@/lib/catalogue-scope": { isCatalogueRoute: () => true },
    "@/i18n/navigation": { usePathname: () => "/products", useRouter: () => ({
      replace: (...args) => state.routes.push(args), refresh: () => state.routes.push("refresh"),
    }) },
    "../actions/store-preference": { saveStorePreference: async (...args) => { state.calls.push(args); return state.result; } },
    "./store-transition.module.css": { default: {} },
  };
  const exports = {};
  new Function("require", "exports", "window", code)(name => mocks[name] ?? {}, exports, { location });
  const render = () => {
    cursor = 0;
    const [dialog, trigger, cities, confirm] = exports.StoreLocationPicker({
      locale: `${language}-SA`, initialOpen: true, initialCountry: country, copy: {},
      stores: [{ code: country, languages: [language], name: { en: "Kuwait", ar: "الكويت" } }],
    }).props.children;
    return { dialog, trigger, cities, confirm, save: cities && cities.props.footer.props.children[2].props.onClick };
  };
  return { state, location, render };
}

test("only a saved market change locks the picker through route replacement", async () => {
  for (const language of ["ar", "en"]) {
    const { state, render } = picker("KW", language);
    const { save } = render();
    save(); save();
    await Promise.resolve();
    assert.equal(state.calls.length, 1);
    assert.deepEqual(state.routes, [["/products", { locale: `${language}-KW` }]]);
    assert.equal(render().trigger.props.disabled, true);
    assert.match(render().dialog.props["aria-label"], language === "ar" ? /الكويت/ : /Kuwait/);
    state.switching = false;
    assert.equal(render().dialog, false);
    assert.equal(render().trigger.props.disabled, false);
  }
});

test("confirmation cancellation, failed save and intervening navigation never start a switch", async () => {
  for (const kind of ["confirmation-required", "failed", "saved"]) {
    const { state, render, location } = picker();
    state.result = { kind, cartCountry: "SA" };
    render().save();
    if (kind === "saved") location.href = "/sa-en";
    await Promise.resolve();
    if (kind === "confirmation-required") render().confirm.props.onOpenChange(false);
    if (kind === "failed") assert.equal(render().cities.props.footer.props.children[0].props.role, "alert");
    assert.equal(render().dialog, false);
    assert.deepEqual(state.routes, []);
  }
});

test("same-country preferences still refresh in place", async () => {
  const { state, render } = picker("SA");
  render().save();
  await Promise.resolve();
  assert.deepEqual(state.routes, ["refresh"]);
  assert.equal(render().dialog, false);
});
