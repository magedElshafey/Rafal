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
  require: id => id === "@/i18n/routing" ? { getStoreRoute: locale => ({ country: locale.slice(3), language: locale.slice(0, 2) }) }
    : id === "./api-error" ? { ApiError: class ApiError extends Error { constructor(details) { super(details.message); this.status = details.status; } } }
    : id === "./backend-request" ? { backendRequest: (_locale, request) => request }
    : require(id),
});

test("inactive AE cannot silently use Saudi API responses", async () => {
  let reads = 0;
  const transport = { request: async () => { reads++; return { success: true, data: [{ code: "SA", locales: ["en", "ar"] }] }; } };
  await assert.rejects(mod.exports.assertActiveCountry(transport, "en-AE"), error => error.status === 403);
  assert.equal(reads, 1);
  await mod.exports.assertActiveCountry(transport, "en-SA");
  assert.equal(reads, 2);
});

test("active AE is admitted by the public directory", async () => {
  const transport = { request: async () => ({ success: true, data: [{ code: "AE", locales: ["en", "ar"] }] }) };
  await mod.exports.assertActiveCountry(transport, "ar-AE");
});

test("Kuwait must be active and support the requested language", async () => {
  const transport = { request: async () => ({ success: true, data: [{ code: "KW", locales: ["ar"] }] }) };
  await mod.exports.assertActiveCountry(transport, "ar-KW");
  await assert.rejects(mod.exports.assertActiveCountry(transport, "en-KW"), error => error.status === 403);
});

test("concurrent browser requests share preflight only within the same locale", async () => {
  const pending = [];
  const clientSource = readFileSync(new URL("../src/lib/api/client-api.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(clientSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(compiled, { module: loaded, exports: loaded.exports, require: id => ({
    "@/config/client-env": { clientEnv: { apiBaseUrl: "https://api.example.test" } },
    "./http-client": { createHttpClient: () => ({ request: async req => req.locale }) },
    "./backend-request": { backendRequest: (locale, req) => ({ ...req, locale }) },
    "./active-country": { assertActiveCountry: (_transport, locale) => new Promise(resolve => pending.push({ locale, resolve })) },
  })[id] });
  const read = locale => loaded.exports.createClientApi(locale).request({ path: "/regions" });
  const batch = [read("ar-KW"), read("ar-KW"), read("en-AE")];
  assert.deepEqual(pending.map(row => row.locale), ["ar-KW", "en-AE"]);
  pending.forEach(row => row.resolve());
  assert.deepEqual(await Promise.all(batch), ["ar-KW", "ar-KW", "en-AE"]);
  const later = read("ar-KW");
  assert.equal(pending.length, 3);
  pending[2].resolve();
  await later;
});
