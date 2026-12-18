import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/cart/actions/cart-action-errors.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
class ApiError extends Error {
  constructor(status, details) { super("Rejected"); this.status = status; this.details = details; }
}
const loaded = { exports: {} };
vm.runInThisContext(`(function(exports, require) { ${code}\n})`)(loaded.exports, name => {
  if (name === "@/lib/api/api-error") return { ApiError };
  if (name === "@/features/cart/server/guest-cart-session") return { GuestCartSessionError: class extends Error {} };
  return {};
});

test("documented max_order_quantity 422 preserves the authoritative cap", () => {
  assert.deepEqual(loaded.exports.mapCartActionError(new ApiError(422, { code: "max_order_quantity", max_quantity: 5 })),
    { code: "quantity-limit-exceeded", maxOrderQuantity: 5 });
});

test("other validation remains a rejected mutation", () => {
  assert.equal(loaded.exports.mapCartActionError(new ApiError(422, { quantity: ["invalid"] })).code,
    "validation-rejected");
});
