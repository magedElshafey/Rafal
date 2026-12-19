import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function load(relative, stubs) {
  const code = ts.transpileModule(readFileSync(new URL(`../${relative}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInThisContext(`(function(require, module, exports) { ${code}\n})`)((name) => {
    if (name in stubs) return stubs[name];
    throw new Error(`Unexpected import: ${name}`);
  }, module, module.exports);
  return module.exports;
}

const recipient = { name: "Recipient", phone: "+966501234567", cityId: 1, district: "Center", streetDetails: "Street" };
const input = { kind: "recipient", giftWrap: false, isAnonymous: false, message: "Card", senderName: "Mona", hidePrice: false, recipient };

test("gift action validates named and anonymous sender, card length and persisted hide-price", async () => {
  const received = [];
  const { updateCartGift } = load("src/features/cart/actions/update-cart-gift.ts", {
    "next-intl": { hasLocale: () => true },
    "@/i18n/routing": { routing: { locales: ["en"] } },
    "@/features/cart/server/cart-boundary": { updateCurrentCartGift: async (value) => { received.push(value); return { gift: {} }; } },
    "@/features/cart/server/guest-cart-session": { GuestCartSessionError: class extends Error {} },
    "@/lib/api/api-error": { ApiError: class extends Error {} },
    "@/lib/phone/store-mobile": { normalizeStoreMobile: value => value },
  });
  assert.equal((await updateCartGift(input, "en")).ok, true);
  assert.equal(received[0].senderName, "Mona");
  assert.equal(received[0].hidePrice, false);
  assert.equal((await updateCartGift({ ...input, senderName: "M" }, "en")).ok, false);
  assert.equal((await updateCartGift({ ...input, senderName: "M".repeat(31) }, "en")).ok, false);
  assert.equal((await updateCartGift({ ...input, message: "a".repeat(151) }, "en")).ok, false);
  assert.equal((await updateCartGift({ ...input, message: "a".repeat(150) }, "en")).ok, true);
  assert.equal((await updateCartGift({ ...input, isAnonymous: true, senderName: null }, "en")).ok, true);
  assert.equal(received.at(-1).senderName, null);
});

test("gift boundary sends canonical card text once and omits anonymous sender", async () => {
  const bodies = [];
  const { updateCurrentCartGift } = load("src/features/cart/server/cart-boundary.ts", {
    "server-only": {},
    "@/i18n/routing": { getStoreRoute: () => ({ country: "SA" }) },
    "@/features/cart/api/cart-api.server": { updateCartGiftDto: async (_identity, _locale, body) => {
      bodies.push(body); return { success: true, data: {} };
    } },
    "@/features/cart/api/cart-mapper": { mapCartData: () => ({}) },
    "@/features/cart/server/cart-auth-context": { resolveCartTransportIdentity: async () => ({ kind: "authenticated" }) },
    "@/features/cart/server/guest-cart-session": {},
    "@/features/location/server/guest-city-session": {},
  });
  await updateCurrentCartGift(input, "en");
  await updateCurrentCartGift({ ...input, isAnonymous: true, senderName: null }, "en");
  assert.deepEqual([bodies[0].gift_sender_name, bodies[0].gift_card_text, bodies[0].gift_hide_price], ["Mona", "Card", false]);
  assert.equal(bodies[1].gift_sender_name, undefined);
  assert.equal(bodies[1].gift_card_text, "Card");
  assert.equal("gift_message" in bodies[0], false);
  assert.equal("gift_message" in bodies[1], false);
});
