import assert from "node:assert/strict";
import test from "node:test";

import { selectProductBadges } from "./select-product-badges.ts";

test("badge selection preserves backend order and caps presentation at two", () => {
  assert.equal(selectProductBadges(undefined, ["Legacy"]), null);
  assert.deepEqual(selectProductBadges([], []), []);
  assert.deepEqual(selectProductBadges(["new"], ["New"]), [{ key: "new", label: "New" }]);
  assert.deepEqual(selectProductBadges(["best_seller", "free_shipping", "discount"], ["Best", "Free", "Sale"]), [
    { key: "best_seller", label: "Best" },
    { key: "free_shipping", label: "Free" },
  ]);
  assert.deepEqual(selectProductBadges(["future_badge", "best_seller", "other", "free_shipping"], ["Future", "Best", "Other", "Free"]), [
    { key: "best_seller", label: "Best" },
    { key: "free_shipping", label: "Free" },
  ]);
});
