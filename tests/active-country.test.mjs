import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = readFileSync(new URL("../src/lib/api/active-country.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, {
  module: mod, exports: mod.exports,
  require: id => id === "@/i18n/routing" ? { getStoreRoute: locale => ({ country: locale.endsWith("AE") ? "AE" : "SA" }) }
    : id === "./api-error" ? { ApiError: class ApiError extends Error { constructor(details) { super(details.message); this.status = details.status; } } }
    : id === "./backend-request" ? { backendRequest: (_locale, request) => request }
    : require(id),
});

test("inactive AE cannot silently use Saudi API responses", async () => {
  let reads = 0;
  const transport = { request: async () => { reads++; return { success: true, data: [{ code: "SA" }] }; } };
  await assert.rejects(mod.exports.assertActiveCountry(transport, "en-AE"), error => error.status === 403);
  assert.equal(reads, 1);
  await mod.exports.assertActiveCountry(transport, "en-SA");
  assert.equal(reads, 1);
});

test("active AE is admitted by the public directory", async () => {
  const transport = { request: async () => ({ success: true, data: [{ code: "AE" }] }) };
  await mod.exports.assertActiveCountry(transport, "ar-AE");
});
