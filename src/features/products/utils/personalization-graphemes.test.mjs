import assert from "node:assert/strict";
import test from "node:test";

import { countPersonalizationGraphemes, limitPersonalizationEdit, truncatePersonalizationGraphemes } from "./personalization-graphemes.ts";

test("Arabic combining marks count as one character", () => {
  const text = "عَ\u0651لي";
  assert.equal(countPersonalizationGraphemes(text), 3);
  assert.equal(truncatePersonalizationGraphemes(text, 1), "عَ\u0651");
});

test("paste truncation keeps whole graphemes and permitted digits and spaces", () => {
  assert.equal(truncatePersonalizationGraphemes("A\u0301 12🙂", 5), "A\u0301 12🙂");
  assert.equal(countPersonalizationGraphemes("A\u0301 12🙂"), 5);
  assert.equal(truncatePersonalizationGraphemes("A\u0301 12🙂more", 3), "A\u0301 1");
});

test("full input rejects middle insertion without losing its suffix", () => {
  assert.deepEqual(limitPersonalizationEdit("ABCDE", "ABXYCDE", 5, 4), { text: "ABCDE", caret: 2 });
  assert.deepEqual(limitPersonalizationEdit("ABCDE", "ABXCDE", 5, 3), { text: "ABCDE", caret: 2 });
});

test("selected replacement uses only available capacity and keeps the rest", () => {
  assert.deepEqual(limitPersonalizationEdit("ABCDE", "ABXYZE", 5, 5), { text: "ABXYE", caret: 4 });
  assert.deepEqual(limitPersonalizationEdit("ABCDE", "ABE", 5, 2), { text: "ABE", caret: 2 });
});

test("Arabic marks stay attached and composition completion is bounded", () => {
  assert.deepEqual(limitPersonalizationEdit("علي", "عَلي", 3, 2), { text: "عَلي", caret: 2 });
  assert.deepEqual(limitPersonalizationEdit("ABCD", "AB漢字CD", 5, 4), { text: "AB漢CD", caret: 3 });
});
