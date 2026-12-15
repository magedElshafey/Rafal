import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const require = createRequire(import.meta.url);

test("market city field reserves its loading area and describes empty or failed directories", () => {
  const code = ts.transpileModule(read("src/components/ui/city-picker-dialog.tsx"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const stubs = {
    "@/components/ui/icons": { XIcon: "svg" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/native-select": { NativeSelect: ({ loading, ...props }) => React.createElement("select", { ...props, "aria-busy": loading }) },
    "@/lib/utils": { cn: (...args) => args.filter(Boolean).join(" ") },
  };
  const exports = {};
  vm.runInNewContext(code, { exports, require: id => stubs[id] ?? require(id) });
  for (const state of ["loading", "empty", "failed", "ready"]) {
    const help = state === "failed" ? "Directory unavailable" : "Browse or choose another country";
    const html = renderToStaticMarkup(React.createElement(exports.CityPickerDialog, {
      isOpen: true, selectLabel: "City", cities: state === "ready" ? [{ id: 1, name: "Riyadh" }] : [],
      getOptionLabel: city => city.name, copy: { empty: help, loading: "Loading cities", searchPlaceholder: "Choose city" },
      isLoading: state === "loading",
    }));
    assert.ok(html.includes("min-h-24"));
    const select = html.match(/<select[^>]*>/)[0];
    assert.equal(select.includes("disabled"), state !== "ready");
    const guidance = select.match(/aria-describedby="([^"]+)"/);
    assert.equal(Boolean(guidance), state === "empty" || state === "failed");
    if (guidance) assert.ok(html.includes(`<p id="${guidance[1]}" class="wrap-anywhere type-body-sm text-gray-600">${help}</p>`));
    assert.ok(!html.match(/<option[^>]*>[^<]*<\/option>/g).some(option => option.includes(help)));
  }
});

test("mobile navigation and secondary commerce labels use readable token pairs", () => {
  const css = read("src/app/globals.css");
  const luminance = token => {
    const hex = css.match(new RegExp("--color-" + token + ": #([0-9a-f]{6})"))[1];
    const [r, g, b] = hex.match(/../g).map(pair => parseInt(pair, 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const [foreground, background] of [["gray-600", "gray-0"], ["gray-600", "gray-50"], ["gold-700", "gold-50"]]) {
    assert.ok((luminance(background) + 0.05) / (luminance(foreground) + 0.05) >= 4.5);
  }
  const nav = read("src/components/shell/storefront/mobile-navigation/MobileBottomNavigationClient.tsx");
  assert.match(nav, /type-mobile-navigation-label text-gray-600/);
  assert.match(nav, /bg-gold-50 font-medium text-gold-700/);
  for (const file of ["orders/components/order-list-item.tsx", "products/components/product-personalization-fields.tsx"]) {
    assert.match(read("src/features/" + file), /type-caption text-gray-600/);
  }
});
