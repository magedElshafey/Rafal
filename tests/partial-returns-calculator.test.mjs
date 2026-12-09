import assert from "node:assert/strict";
import test from "node:test";
import { allocateFixedDiscount, allocatePercentageDiscount, calculateRefund, minor, money } from "../scripts/partial-returns/calculator.mjs";
import { referenceOrder } from "../scripts/partial-returns/domain.mjs";
import { applyReturnQaFixture } from "../scripts/partial-returns/qa-fixtures.mjs";

for (const name of ["necklace", "fees"]) test(`canonical ${name} full-fault worked example`, () => {
  const order = referenceOrder(); applyReturnQaFixture(order, name);
  const quote = calculateRefund(order, [{ order_line_id: 101, quantity: 1, rafal_fault: true }]);
  assert.equal(quote.amount, name === "necklace" ? "175.00" : "190.00");
  assert.equal(quote.vat, name === "necklace" ? "22.83" : "24.79");
  assert.deepEqual(quote.fees.map(f => [f.code, f.amount]), name === "necklace" ? [["shipping", "25.00"]] : [["shipping", "25.00"], ["gift_wrap", "15.00"]]);
  assert.equal(order.paid_total, name === "necklace" ? "175.00" : "200.00");
});

export function financialOrder() {
  return { currency: "SAR", paid_total: "700.00", settlements: [],
    lines: [
      { order_line_id: 101, purchased_quantity: 5, delivered_quantity: 5, unit_price: "90.00", engraving_unit_amount: "0.00", allocated_discount: "45.00", paid_line_amount: "405.00", vat_rate: "0.15" },
      { order_line_id: 102, purchased_quantity: 2, delivered_quantity: 2, unit_price: "130.00", engraving_unit_amount: "20.00", allocated_discount: "30.00", paid_line_amount: "270.00", vat_rate: "0.15" },
    ], fees: { shipping: { amount: "25.00", vat_rate: "0.15" }, gift_wrap: { amount: "0.00", vat_rate: "0.15" }, cod_fee: { amount: "0.00", vat_rate: "0.15" } } };
}
const select = (id, quantity, fault = false) => ({ order_line_id: id, quantity, rafal_fault: fault });
function settle(order, selection) {
  const quote = calculateRefund(order, selection);
  order.settlements.push({ lines: quote.lines.filter(l => l.quantity).map(l => ({ ...l, rafal_fault: selection.find(s => s.order_line_id === l.order_line_id).rafal_fault })), fees: quote.fees });
  return quote;
}
test("RF-10517 sequential refunds; P-16 per-line VAT is accepted LOCAL policy, not production Finance approval", () => {
  const order = financialOrder();
  const r1 = settle(order, [select(101, 2)]);
  assert.equal(r1.amount, "162.00"); assert.equal(r1.vat, "21.13");
  const r2 = settle(order, [select(101, 3, true), select(102, 1, true)]);
  assert.equal(r2.amount, "378.00"); assert.equal(r2.vat, "49.31");
  const r3 = settle(order, [select(102, 1, true)]);
  assert.equal(r3.amount, "135.00"); assert.deepEqual(r3.fees, []);
  assert.equal(money([r1, r2, r3].reduce((total, q) => total + minor(q.amount), 0n)), "675.00");
});
test("historical discount allocation, deterministic ties, percentage and exact decimal rejection", () => {
  assert.deepEqual(allocateFixedDiscount(["100.00", "100.00", "100.00"], "10.00"), ["3.34", "3.33", "3.33"]);
  assert.deepEqual(allocateFixedDiscount(["200.00", "100.00"], "30.00"), ["20.00", "10.00"]);
  assert.deepEqual(allocatePercentageDiscount(["450.00", "300.00"], "0.10"), ["45.00", "30.00"]);
  for (const value of [1.1, "1.001", "-1.00", null]) assert.throws(() => minor(value));
  assert.throws(() => allocateFixedDiscount(["1.00"], "2.00"));
});

test("INT-07 fixed remainder subtraction respects immutable ties and fails closed when irreconcilable", () => {
  assert.deepEqual(allocateFixedDiscount(["0.01", "0.01", "0.01"], "0.02"), ["0.00", "0.01", "0.01"]);
  assert.deepEqual(allocateFixedDiscount(["0.00", "0.00"], "0.00"), ["0.00", "0.00"]);
  assert.throws(() => allocateFixedDiscount(Array(10).fill("0.01"), "0.05"), { code: "HISTORICAL_FINANCIAL_DATA_UNAVAILABLE" });
});
function smallOrder(paid, n) {
  const order = financialOrder();
  order.lines = [{ ...order.lines[0], purchased_quantity: n, delivered_quantity: n, unit_price: paid, allocated_discount: money(minor(paid) * BigInt(n - 1)), paid_line_amount: paid }];
  order.paid_total = paid; order.fees.shipping.amount = "0.00";
  return order;
}
test("final units reconcile remaining line amount", () => {
  const order = smallOrder("100.00", 3);
  assert.equal(settle(order, [select(101, 1)]).amount, "33.33");
  assert.equal(settle(order, [select(101, 2)]).amount, "66.67");
});
test("low-value protection preserves zero-value refundable units", () => {
  const order = smallOrder("0.02", 4);
  assert.equal(settle(order, [select(101, 1)]).amount, "0.01");
  assert.equal(settle(order, [select(101, 1)]).amount, "0.01");
  const third = settle(order, [select(101, 1)]);
  assert.equal(third.amount, "0.00"); assert.equal(third.lines[0].quantity, 1);
  assert.equal(calculateRefund(order, [select(101, 1)]).amount, "0.00");
});
test("all-fault final settlement alone includes shipping/gift; never COD", () => {
  const order = financialOrder(); order.fees.gift_wrap.amount = "10.00"; order.fees.cod_fee.amount = "5.00"; order.paid_total = "715.00";
  settle(order, [select(101, 5, true)]);
  const selection = [select(102, 2, true)];
  for (const stage of ["customer", "review"]) { const q = calculateRefund(order, selection, stage); assert.deepEqual(q.fees, []); assert.equal(q.fees_eligibility, "conditional"); }
  const q = settle(order, selection);
  assert.equal(q.amount, "305.00"); assert.deepEqual(q.fees.map(f => f.code), ["shipping", "gift_wrap"]);
  assert.equal(calculateRefund(order, []).remaining_paid, "5.00");
});
test("reject corrupt historical data, duplicate/excess quantities and irreconcilable settlement history", () => {
  for (const mutate of [o => delete o.lines[0].paid_line_amount, o => o.lines[0].allocated_discount = "0.00", o => o.lines[0].delivered_quantity = 6,
    o => o.settlements.push({ lines: [{ order_line_id: 101, quantity: 1, amount: "80.00", rafal_fault: true }], fees: [] })]) {
    const order = financialOrder(); mutate(order); assert.throws(() => calculateRefund(order, [select(101, 1)]), { code: "HISTORICAL_FINANCIAL_DATA_UNAVAILABLE" });
  }
  assert.throws(() => calculateRefund(financialOrder(), [select(101, 1), select(101, 1)]), { code: "INVALID_QUANTITY" });
  assert.throws(() => calculateRefund(financialOrder(), [select(101, 6)]), { code: "INVALID_QUANTITY" });
});
test("order cap reports full 150 against 100, without clamping or mutating facts", () => {
  const order = smallOrder("150.00", 1); order.paid_total = "100.00";
  const before = structuredClone(order), quote = calculateRefund(order, [select(101, 1)]);
  assert.equal(quote.amount, "150.00"); assert.equal(quote.remaining_paid, "100.00"); assert.equal(quote.cap_passed, false);
  assert.deepEqual(order, before);
});
