import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);

function harness({ cityId = null } = {}) {
  const calls = [], sessions = [], writesAfterUnmount = [];
  const fibers = new Map();
  const cities = [{ id: 1, name: "Riyadh", regionName: "Riyadh" }];
  let locale = "en";
  let active, cursor;
  let resolveViewport;
  const Canvas = () => null;
  const Button = () => null;
  const RafalModal = () => null;
  const navigator = { geolocation: { getCurrentPosition(success, failure) { calls.push({ success, failure }); } } };
  const react = {
    ...React,
    useId: () => "picker-id",
    useState(initial) {
      const index = cursor++, fiber = active;
      if (!(index in fiber.hooks)) fiber.hooks[index] = typeof initial === "function" ? initial() : initial;
      return [fiber.hooks[index], next => {
        if (!fiber.mounted) writesAfterUnmount.push(index);
        fiber.hooks[index] = typeof next === "function" ? next(fiber.hooks[index]) : next;
      }];
    },
    useRef(initial) {
      const index = cursor++, fiber = active;
      if (!(index in fiber.hooks)) fiber.hooks[index] = { current: initial };
      return fiber.hooks[index];
    },
    useCallback: fn => { cursor++; return fn; },
    useLayoutEffect: fn => { cursor++; fn(); },
    useEffect(fn, deps) {
      const index = cursor++, fiber = active;
      fiber.pending.push({ index, fn, deps });
    },
  };
  const modules = {
    react,
    "next/dynamic": { __esModule: true, default: () => Canvas },
    "next-intl": { useLocale: () => locale, useTranslations: () => key => key },
    "@tanstack/react-query": { useQuery: () => ({ data: cities, isPending: false, isError: false }) },
    "@/components/ui/button": { Button },
    "@/components/ui/rafal-modal": { RafalModal },
    "@/config/client-env": { clientEnv: { addressMapToken: "test-token" } },
    "@/i18n/routing": { getStoreRoute: () => ({ country: "SA" }) },
    "@/features/location/api/city-query": { cityCatalogQueryOptions: () => ({}) },
    "@/features/location/city-option-label": { cityOptionLabel: city => city.name },
    "@/features/addresses/api/address-geocoding.client": {
      addressCityConflict: () => false,
      resolveCityViewport: () => new Promise(resolve => { resolveViewport = resolve; }),
      reverseGeocodeAddress: () => assert.fail("Lookup is controlled by the picker session"),
      createAddressLookup(_lookup, onResult, onError) {
        let generation = 0;
        const session = {
          selections: [],
          cancel() { generation++; },
          select(point) {
            const selected = { point, generation: ++generation };
            session.selections.push(selected);
            return true;
          },
          deliver(suggestion, index = session.selections.length - 1) {
            const selected = session.selections[index];
            if (selected && selected.generation === generation) onResult(suggestion);
          },
          fail() {
            const selected = session.selections.at(-1);
            if (selected && selected.generation === generation) onError();
          },
        };
        sessions.push(session);
        return session;
      },
    },
  };
  const positionSource = ts.transpileModule(readFileSync("src/features/addresses/utils/current-position.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const positionModule = { exports: {} };
  vm.runInThisContext(`(function(require, module, exports) {${positionSource}\n})`)(require, positionModule, positionModule.exports);
  modules["@/features/addresses/utils/current-position"] = positionModule.exports;
  const source = ts.transpileModule(readFileSync("src/features/addresses/components/address-map-picker.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const pickerModule = { exports: {} };
  vm.runInNewContext(source, { module: pickerModule, exports: pickerModule.exports, navigator, setTimeout, clearTimeout,
    AbortController, Date, console, require: name => modules[name] ?? require(name) });

  function render(fiberName, component, props) {
    const fiber = fibers.get(fiberName) ?? { hooks: [], effects: new Map(), pending: [], mounted: true };
    fibers.set(fiberName, fiber); active = fiber; cursor = 0; fiber.pending = [];
    const tree = component(props);
    for (const { index, fn, deps } of fiber.pending) {
      const previous = fiber.effects.get(index);
      if (previous && deps && previous.deps?.length === deps.length && deps.every((value, i) => value === previous.deps[i])) continue;
      previous?.cleanup?.();
      fiber.effects.set(index, { deps, cleanup: fn() });
    }
    active = null;
    return tree;
  }
  function unmount(name) {
    const fiber = fibers.get(name);
    fiber.mounted = false;
    for (const effect of fiber.effects.values()) effect.cleanup?.();
  }
  function find(tree, predicate) {
    if (!tree || typeof tree !== "object") return null;
    if (predicate(tree)) return tree;
    for (const child of React.Children.toArray(tree.props?.children)) {
      const found = find(child, predicate);
      if (found) return found;
    }
    return null;
  }
  const props = { cityId, enableCurrentLocation: true, onCityChange() {}, onSuggestion() {} };
  const outer = () => render("outer", pickerModule.exports.AddressMapPicker, props);
  find(outer(), node => node.type === Button).props.onClick();
  const content = find(outer(), node => node.type?.name === "PickerContent");
  const inner = (overrides = {}) => render("inner", content.type, { ...content.props, ...overrides });
  return { inner, find, Button, Canvas, calls, sessions, unmount, writesAfterUnmount,
    setLocale(value) { locale = value; }, resolveViewport: value => resolveViewport?.(value) };
}

function locationAction(h, tree) {
  return h.find(tree, node => node.type === h.Button && node.props.children === "currentUse");
}
function canvas(h, tree) { return h.find(tree, node => node.type === h.Canvas); }
function point(lat, lng) { return { coords: { latitude: lat, longitude: lng } }; }

test("manual map movement and direct pin selection beat pending geolocation", () => {
  const h = harness();
  locationAction(h, h.inner()).props.onClick();
  assert.equal(h.calls.length, 1);
  canvas(h, h.inner()).props.onMoveStart();
  canvas(h, h.inner()).props.onCandidate({ lat: 1, lng: 2 });
  h.calls[0].success(point(24, 46));
  assert.equal(canvas(h, h.inner()).props.viewport, null);
  assert.deepEqual(h.sessions[0].selections.map(item => item.point), [{ lat: 1, lng: 2 }]);
  locationAction(h, h.inner()).props.onClick();
  canvas(h, h.inner()).props.onCandidate({ lat: 3, lng: 4 });
  h.calls[1].success(point(25, 47));
  assert.deepEqual(h.sessions[0].selections.at(-1).point, { lat: 3, lng: 4 });
});

test("a successful browser position keeps its programmatic focus and one reverse candidate", () => {
  const h = harness();
  locationAction(h, h.inner()).props.onClick();
  h.calls[0].success(point(24, 46));
  const tree = h.inner();
  assert.deepEqual(canvas(h, tree).props.viewport.center, { lat: 24, lng: 46 });
  assert.deepEqual(h.sessions[0].selections.map(item => item.point), [{ lat: 24, lng: 46 }]);
  assert.ok(h.find(tree, node => node.type === "p" && node.props.children === "currentFound"));
  canvas(h, tree).props.onCandidate({ lat: 25, lng: 47 });
  h.sessions[0].deliver({ countryStatus: "saudi", district: "Old" }, 0);
  assert.equal(h.find(h.inner(), node => node.type === "dd" && node.props.children === "Old"), null);
  h.sessions[0].deliver({ countryStatus: "saudi", district: "New" });
  assert.ok(h.find(h.inner(), node => node.type === "dd" && node.props.children === "New"));
});

test("disabled and closed pickers ignore late position and reverse results and can retry", () => {
  const h = harness();
  locationAction(h, h.inner()).props.onClick();
  canvas(h, h.inner()).props.onCandidate({ lat: 1, lng: 2 });
  h.inner({ disabled: true });
  h.calls[0].success(point(24, 46));
  h.sessions[0].fail();
  const disabledTree = h.inner({ disabled: true });
  assert.equal(canvas(h, disabledTree).props.viewport, null);
  assert.equal(h.find(disabledTree, node => node.type === "p" && node.props.children === "error"), null);
  assert.equal(h.sessions[0].selections.length, 1);
  assert.equal(locationAction(h, h.inner()).props.children, "currentUse");
  locationAction(h, h.inner()).props.onClick();
  h.unmount("inner");
  h.calls[1].success(point(24, 46));
  h.sessions[0].fail();
  assert.deepEqual(h.writesAfterUnmount, []);
});

test("manual selection prevents pending city focus; market change rejects old callbacks", async () => {
  const h = harness({ cityId: 1 });
  h.inner();
  await new Promise(resolve => setTimeout(resolve, 370));
  canvas(h, h.inner()).props.onCandidate({ lat: 1, lng: 2 });
  h.resolveViewport({ center: { lat: 24, lng: 46 } });
  await Promise.resolve();
  assert.equal(canvas(h, h.inner()).props.viewport, null);
  locationAction(h, h.inner()).props.onClick();
  h.setLocale("ar");
  h.inner();
  h.calls[0].success(point(25, 47));
  assert.equal(canvas(h, h.inner()).props.viewport, null);
});
