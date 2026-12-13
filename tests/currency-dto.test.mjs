import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = readFileSync(new URL("../src/lib/api/currency-dto.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, { module: mod, exports: mod.exports, require });
const { parseCurrencyDto } = mod.exports;

test("Laravel currency DTO preserves two and three decimal precision", () => {
  assert.deepEqual({ ...parseCurrencyDto({ code: "SAR", symbol: "SAR", decimals: 2 }, "currency") },
    { code: "SAR", symbol: "SAR", decimals: 2 });
  assert.deepEqual({ ...parseCurrencyDto({ code: "KWD", symbol: "KWD", decimals: 3 }, "currency") },
    { code: "KWD", symbol: "KWD", decimals: 3 });
});

test("malformed currency metadata fails closed", () => {
  for (const value of ["SAR", null, { code: "SAR", symbol: "SAR", decimals: 2.5 },
    { code: "SAR", symbol: "", decimals: 2 }]) {
    assert.throws(() => parseCurrencyDto(value, "currency"));
  }
});
