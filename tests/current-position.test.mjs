import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync("src/features/addresses/utils/current-position.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadedModule = { exports: {} };
vm.runInThisContext(`(function(require, module, exports) { ${source}\n})`)(require, loadedModule, loadedModule.exports);
const { createCurrentPositionRequest } = loadedModule.exports;

function fixture() {
  const calls = [], points = [], failures = [];
  const geolocation = { getCurrentPosition(success, failure, options) { calls.push({ success, failure, options }); } };
  const request = createCurrentPositionRequest(geolocation, point => points.push(point), failure => failures.push(failure));
  return { request, calls, points, failures };
}

test("current position is explicit, bounded and duplicate requests are ignored", () => {
  const { request, calls, points } = fixture();
  assert.equal(calls.length, 0);
  assert.equal(request.request(), true);
  assert.equal(request.request(), false);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].options, { timeout: 10_000, maximumAge: 0, enableHighAccuracy: false });
  calls[0].success({ coords: { latitude: 24.7, longitude: 46.7 } });
  assert.deepEqual(points, [{ lat: 24.7, lng: 46.7 }]);
  assert.equal(request.pending, false);
});

test("permission, timeout, unavailable, unsupported and invalid positions keep retry available", () => {
  const { request, calls, failures } = fixture();
  for (const [code, expected] of [[1, "permission"], [3, "timeout"], [2, "unavailable"]]) {
    request.request();
    calls.at(-1).failure({ code });
    assert.equal(failures.at(-1), expected);
    assert.equal(request.pending, false);
  }
  request.request();
  calls.at(-1).success({ coords: { latitude: 91, longitude: 46 } });
  assert.equal(failures.at(-1), "invalid");
  assert.equal(request.request(), true);
  const unsupported = [];
  const absent = createCurrentPositionRequest(undefined, () => assert.fail(), error => unsupported.push(error));
  assert.equal(absent.request(), false);
  assert.deepEqual(unsupported, ["unsupported"]);
});

test("closed forms and newer requests ignore stale browser callbacks", () => {
  const { request, calls, points, failures } = fixture();
  request.request();
  request.cancel();
  calls[0].success({ coords: { latitude: 1, longitude: 2 } });
  assert.deepEqual(points, []);
  request.request();
  calls[0].failure({ code: 1 });
  calls[1].success({ coords: { latitude: 3, longitude: 4 } });
  assert.deepEqual(points, [{ lat: 3, lng: 4 }]);
  assert.deepEqual(failures, []);
});

test("current-location translations remain aligned across AR and EN", () => {
  for (const locale of ["ar", "en"]) {
    const copy = JSON.parse(readFileSync(`src/messages/${locale}/common.json`, "utf8")).addressMap;
    for (const key of ["currentUse", "currentLoading", "currentFound", "currentRetry", "currentPermission", "currentTimeout", "currentUnavailable", "currentUnsupported", "currentInvalid", "currentProviderUnavailable"]) assert.ok(copy[key]);
  }
});
