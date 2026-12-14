import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const code = ts.transpileModule(readFileSync("src/features/location/components/store-location-picker.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function picker(country = "KW", language = "en", city = null) {
  const slots = [];
  let cursor = 0;
  const state = { calls: [], routes: [], result: { kind: "saved" }, switching: false, city, effects: [], query: { data: [], isPending: false, isError: false } };
  const location = { href: "/sa-en/products", search: "" };
  const messages = JSON.parse(readFileSync(`src/messages/${language}/common.json`, "utf8")).storePicker;
  const mocks = {
    react: {
      useEffect: (effect) => state.effects.push(effect),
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
    "@tanstack/react-query": { useQuery: () => state.query },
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
    state.effects = [];
    const [dialog, trigger, cities, confirm] = exports.StoreLocationPicker({
      locale: `${language}-SA`, initialOpen: true, initialCountry: country, copy: {},
      city: state.city,
      stores: [{ code: country, languages: [language], name: { en: "Kuwait", ar: "الكويت" } }],
    }).props.children;
    state.effects.forEach((effect) => effect());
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
    assert.equal(render().dialog.type, "dialog");
    assert.equal(render().trigger.props.disabled, true);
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

test("same-country city changes show transition through refresh acknowledgement", async () => {
  const { state, render } = picker("SA", "en", { id: 1, name: "A" });
  state.query.data = [{ id: 1, name: "A" }, { id: 2, name: "B" }];
  render().cities.props.onSelect({ id: 2, name: "B" });
  render().save();
  assert.equal(render().dialog.type, "dialog");
  await Promise.resolve();
  assert.deepEqual(state.routes, ["refresh"]);
  assert.equal(render().dialog.type, "dialog");
  state.city = { id: 2, name: "B" };
  render();
  assert.equal(render().dialog, false);
});

test("country changes clear city selection and block confirmation during pending or failed city reads", () => {
  const { state, render } = picker("SA", "en", { id: 1, name: "A" });
  assert.equal(render().cities.props.footer.props.children[2].props.disabled, true);
  const countryRadios = render().cities.props.controls.props.children[1].props.children;
  countryRadios[0].props.children[0].props.onChange();
  state.query = { data: [{ id: 1, name: "Stale" }], isPending: true, isError: false };
  const loading = render().cities;
  assert.equal(loading.props.selectedCityId, undefined);
  assert.equal(loading.props.isLoading, true);
  assert.equal(loading.props.footer.props.children[2].props.disabled, true);
  state.query = { data: undefined, isPending: false, isError: true };
  assert.equal(render().cities.props.footer.props.children[2].props.disabled, true);
  state.query = { data: [{ id: 2, name: "B" }], isPending: false, isError: false };
  assert.equal(render().cities.props.footer.props.children[2].props.disabled, true);
  render().cities.props.onSelect({ id: 2, name: "B" });
  assert.equal(render().cities.props.footer.props.children[2].props.disabled, false);
});

test("city select remains mounted with a stable loading placeholder and no stale options", () => {
  const source = ts.transpileModule(readFileSync("src/components/ui/city-picker-dialog.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const mocks = {
    react: { useRef: () => ({ current: null }), useState: (value) => [value, () => {}], useMemo: (fn) => fn(), useEffect: () => {} },
    "react/jsx-runtime": require("react/jsx-runtime"),
    "@/components/ui/native-select": { NativeSelect: "native-select" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/icons": { CheckIcon: "check", MapPinIcon: "pin", SearchIcon: "search", XIcon: "close" },
    "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") },
  };
  new Function("require", "exports", source)(name => mocks[name] ?? {}, exports);
  const findSelect = (node) => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) return node.map(findSelect).find(Boolean) ?? null;
    if (node.type === "native-select") return node;
    return findSelect(node.props?.children);
  };
  const props = { cities: [{ id: 1, name: "Stale" }], isOpen: true, isLoading: true, selectedCityId: 1,
    selectLabel: "City", onClose() {}, onSelect() {}, copy: { loading: "Loading cities", empty: "Unavailable", searchPlaceholder: "Choose city" } };
  const loading = findSelect(exports.CityPickerDialog(props));
  assert.equal(loading.props.disabled, true);
  assert.equal(loading.props.loading, true);
  assert.equal(loading.props.value, "");
  assert.equal(loading.props.children[0].props.children, "Loading cities");
  assert.equal(loading.props.children[1], false);
  const ready = findSelect(exports.CityPickerDialog({ ...props, isLoading: false }));
  assert.equal(ready.props.disabled, false);
  assert.equal(ready.props.value, 1);
  assert.equal(ready.props.children[1][0].props.children, "Stale");
});
