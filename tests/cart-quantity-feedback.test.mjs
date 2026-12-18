import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as productQuantity from "../src/features/cart/utils/product-quantity.ts";

test("concurrent quantity rejection reconciles only its line and a fresh success clears its feedback", async () => {
  const lines = ["a", "b"].map(id => ({ id, quantity: 1, variant: { id }, product: {} }));
  let canonical = { lines, summary: { totalQuantity: 2 } };
  let cart = canonical;
  const pending = new Map();
  const slots = [];
  let cursor = 0;
  const react = {
    useRef(value) { return slots[cursor++] ??= { current: value }; },
    useCallback(fn) { return fn; },
    useMemo(fn) { return fn(); },
    useEffect() {},
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], next => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
    },
  };
  const client = {
    cancelQueries: async () => {}, invalidateQueries: async () => {}, isMutating: () => 0,
    getQueryData: () => cart, fetchQuery: async () => { cart = canonical; return cart; },
  };
  const modules = {
    react,
    "@tanstack/react-query": { useQueryClient: () => client, useIsMutating: () => 0,
      useMutation: ({ mutationFn }) => ({ mutateAsync: mutationFn }) },
    "@/features/cart/actions/update-cart-line": {
      updateCartLine: (id, quantity) => new Promise(resolve => pending.set(id, { quantity, resolve })),
    },
    "@/features/cart/api/cart-query": {
      currentCartQueryKey: () => [], currentCartQueryOptions: () => ({}),
      currentCartDisplayData: () => cart,
      updateCurrentCartQueryData: (_client, _locale, _city, update) => { cart = update(cart); },
      setCurrentCartQueryData: (_client, _locale, snapshot) => { cart = snapshot; },
    },
    "@/features/cart/utils/product-quantity": productQuantity,
  };
  const file = new URL("../src/features/cart/hooks/use-cart-page-mutations.ts", import.meta.url);
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: name => modules[name] ?? {} });
  const render = () => {
    cursor = 0;
    return exports.useCartPageMutations({ locale: "en-SA", fulfillmentCityId: null, maxQuantity: 10,
      onError: () => assert.fail("line rejection reached the global alert") });
  };
  const mutations = render();
  mutations.changeQuantity("a", 1);
  mutations.changeQuantity("b", 1);
  const flush = mutations.flushPendingMutations();
  assert.equal(mutations.canNavigate(), false);
  assert.deepEqual(cart.lines.map(line => line.quantity), [2, 2]);
  canonical = { lines: [lines[0], { ...lines[1], quantity: 2 }], summary: { totalQuantity: 3 } };
  pending.get("b").resolve({ ok: true, cart: canonical });
  pending.get("a").resolve({ ok: false, error: { code: "quantity-limit-exceeded" } });
  assert.equal((await flush).ok, false);
  assert.deepEqual(cart.lines.map(line => line.quantity), [1, 2]);
  assert.deepEqual([...render().quantityErrors.keys()], ["a"]);
  mutations.changeQuantity("a", 1);
  mutations.changeQuantity("a", 1);
  const newerIntent = mutations.flushPendingMutations();
  pending.get("a").resolve({ ok: false, error: { code: "service-unavailable" } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.get("a").quantity, 3);
  canonical = { lines: [{ ...lines[0], quantity: 3 }, canonical.lines[1]], summary: { totalQuantity: 5 } };
  pending.get("a").resolve({ ok: true, cart: canonical });
  await newerIntent;
  assert.equal(render().quantityErrors.size, 0);
  assert.equal(cart.lines[0].quantity, 3);
});
