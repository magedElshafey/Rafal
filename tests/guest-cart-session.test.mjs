import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function session(initial) {
  const values = new Map(Object.entries(initial));
  const jar = {
    get: name => values.has(name) ? { value: values.get(name) } : undefined,
    set: (name, value) => values.set(name, value),
    delete: name => values.delete(name),
  };
  const source = readFileSync("src/features/cart/server/guest-cart-session.ts", "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(code, {
    module: loaded, exports: loaded.exports, process: { env: { NODE_ENV: "test" } },
    require: name => name === "server-only" ? {} : name === "next/headers" ? { cookies: async () => jar } :
      name === "@/i18n/routing" ? { mainStoreCode: "SA", storeRoutes: { "ar-SA": { country: "SA" }, "en-SA": { country: "SA" }, "ar-AE": { country: "AE" }, "en-AE": { country: "AE" } } } : undefined,
  });
  return { values, ...loaded.exports };
}

test("direct country navigation keeps the one existing guest cart identity", async () => {
  const current = session({ rafal_cart_token_SA: "sa-cart", rafal_cart_token_AE: "old-ae-cart" });
  assert.equal(await current.getGuestCartToken("AE"), "sa-cart");
  await current.persistGuestCartToken("sa-cart", "AE");
  assert.equal(current.values.get("rafal_cart_token"), "sa-cart");
  assert.equal(current.values.has("rafal_cart_token_SA"), false);
  assert.equal(current.values.has("rafal_cart_token_AE"), false);
});

test("clearing or merging removes shared and obsolete country cookies", async () => {
  const current = session({ rafal_cart_token: "shared", rafal_cart_token_SA: "stale-sa", rafal_cart_token_AE: "stale-ae" });
  await current.deleteGuestCartToken("SA");
  assert.equal(await current.getGuestCartToken("AE"), null);
  assert.equal(current.values.size, 0);
});

test("retiring an empty cart removes matching origin and destination fallbacks", async () => {
  const current = session({ rafal_cart_token: "old", rafal_cart_token_AE: "old", rafal_cart_token_KW: "old" });
  await current.deleteGuestCartToken("AE", { token: "old", destination: "KW" });
  assert.equal(await current.getGuestCartToken("KW"), null);
  assert.equal(await current.getGuestCartToken("AE"), null);
});

test("retirement preserves a different shared or legacy guest token", async () => {
  for (const name of ["rafal_cart_token", "rafal_cart_token_KW"]) {
    const current = session({ rafal_cart_token_AE: "old", [name]: "different" });
    await assert.rejects(current.deleteGuestCartToken("AE", { token: "old", destination: "KW" }));
    assert.equal(current.values.get(name), "different");
    assert.equal(current.values.get("rafal_cart_token_AE"), "old");
  }
});

test("retirement fails when the destination still resolves a legacy token after deletion", async () => {
  const current = session({ rafal_cart_token: "old", rafal_cart_token_KW: "old" });
  current.values.delete = name => name !== "rafal_cart_token_KW" && Map.prototype.delete.call(current.values, name);
  await assert.rejects(current.deleteGuestCartToken("AE", { token: "old", destination: "KW" }));
  assert.equal(await current.getGuestCartToken("KW"), "old");
});
