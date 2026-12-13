import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/affiliate-panel/utils/affiliate-payout-validation.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, { module: mod, exports: mod.exports });
const { validateAffiliatePayout, normalizePayoutAmount, payoutMinorUnits } = mod.exports;

test("three decimal payout validates exact wallet precision and international IBAN", () => {
  const input = { amount: "1.250", beneficiary_name: "Test Customer", iban: "GB82WEST12345698765432", save_bank_details: false };
  assert.deepEqual({ ...validateAffiliatePayout(input, "1.000", "2.000", 3) }, {});
  assert.equal(normalizePayoutAmount("1.25", 3), "1.250");
  assert.equal(payoutMinorUnits("1.250", 3), BigInt(1250));
  assert.equal(validateAffiliatePayout({ ...input, amount: "1.2500" }, "1.000", "2.000", 3).amount, "invalid");
});
