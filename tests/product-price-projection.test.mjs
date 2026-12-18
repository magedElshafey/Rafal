import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { formatCurrencyAmount } from "../src/lib/api/currency-dto.ts";

const source = readFileSync(new URL("../src/features/products/api/product-price-projection.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const projection = { exports: {} };
vm.runInThisContext(`(function(exports, require) { ${code}\n})`)(projection.exports, name =>
  name === "@/features/products/utils/catalogue-money" ? { legacyCatalogueCurrency: "SAR" } : {});
const { getVariantPricePresentation, mapVariantPrice, selectLowestDisplayPriceVariant } = projection.exports;

const variant = (original, discounted) => ({
  effective_price: original, effective_price_incl_vat: original,
  discounted_price: discounted, discounted_price_incl_vat: discounted,
});

test("regular, null, equal, and higher discounts keep the regular VAT-inclusive price", () => {
  for (const discounted of [null, "100.000", "101.000"]) {
    const price = getVariantPricePresentation(variant("100.000", discounted));
    assert.equal(price.currentText, "100.000");
    assert.equal(price.originalText, null);
    assert.equal(price.hasDiscount, false);
  }
});

test("genuine variant discount keeps exact decimal strings and follows selection", () => {
  const a = { ...variant("100.125", "90.075"), id: 1 };
  const b = { ...variant("95.000", "89.999"), id: 2 };
  const mapped = mapVariantPrice(a, 10, null, "KWD", { code: "KWD", symbol: "KWD", decimals: 3 });
  assert.equal(mapped.current.amountText, "90.075");
  assert.equal(mapped.compareAt.amountText, "100.125");
  assert.equal(mapped.promotion.percentage, 10);
  assert.equal(selectLowestDisplayPriceVariant([a, b]).id, 2);
});

test("VAT-inclusive discount does not fall back to an exclusive discount", () => {
  const price = getVariantPricePresentation({ ...variant("115.00", null), discounted_price: "80.00" });
  assert.equal(price.currentText, "115.00");
  assert.equal(price.hasDiscount, false);
});

test("only an explicit variant VAT-inclusive discount changes its price", () => {
  assert.equal(getVariantPricePresentation(variant("115.00", null)).currentText, "115.00");
  assert.equal(getVariantPricePresentation(variant("120.00", null)).currentText, "120.00");
  assert.equal(getVariantPricePresentation({ ...variant("115.00", null), discounted_price_incl_vat: "90.000" }).currentText, "90.000");
});

test("SA, AE, and KW use market currency and configured decimal precision", () => {
  for (const [code, amount, decimals, fraction] of [
    ["SAR", "12.50", 2, "50"], ["AED", "12.50", 2, "50"], ["KWD", "12.375", 3, "375"],
  ]) {
    const formatted = formatCurrencyAmount("en", amount, { code, symbol: code, decimals });
    assert.match(formatted, new RegExp(`${code}.*12\\.${fraction}|12\\.${fraction}.*${code}`));
  }
});
