import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createReturnDomain, referenceOrder } from "../scripts/partial-returns/domain.mjs";

const clock = Date.parse("2026-12-03T12:00:00Z");
const customer = { kind: "customer", id: 901, session: "customer", country: "SA" };
const staff = { kind: "staff", id: 1, session: "staff", country: "SA", countries: ["SA"], warehouses: [1], permissions: ["returns.manage", "returns.receive", "orders.refund"] };
function setup(options = {}) {
  const d = createReturnDomain({ orders: [referenceOrder({ now: clock })], now: () => clock, ...options });
  const o = d.ledger.get("RF-10517");
  const versions = r => ({ expected_order_version: o.order_version, ...(r ? { expected_return_version: r.version } : {}) });
  function create(quantity = 2) {
    const lines = [{ order_line_id: 101, quantity, reason_code: "no_longer_needed" }];
    const q = d.quote(o, null, customer, { lines }, "customer");
    const body = { ...versions(), quote_token: q.quote_token, lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })), bank_details: null };
    const result = d.create(o, customer, body, randomUUID()); assert.equal(result.status, 201);
    return d.returns.get(result.body.data.return_id);
  }
  function review(r, approved = r.lines[0].requested_quantity) {
    const result = d.review(o, r, staff, { ...versions(r), lines: [{ order_line_id: 101, approved_quantity: approved, rejection_reason: approved < r.lines[0].requested_quantity ? "Synthetic reason" : null, rafal_fault: approved ? false : null }], instructions: approved ? "Synthetic instructions" : null }, randomUUID());
    assert.equal(result.status, 200);
  }
  function receipt(r, quantity = r.lines[0].approved_quantity) {
    const result = d.receipt(o, r, staff, { ...versions(r), lines: [{ order_line_id: 101, sellable_quantity: quantity, damaged_quantity: 0, nonmatching_quantity: 0, evidence: [] }], note: null }, randomUUID());
    assert.equal(result.status, 200);
  }
  function refundBody(r, exclusions = []) {
    const lines = [{ order_line_id: 101, exclusions }], q = d.quote(o, r, staff, { lines }, "final");
    return { ...versions(r), lines, quote_token: q.quote_token, transfer_record: null };
  }
  return { d, o, versions, create, review, receipt, refundBody };
}
test("partial approval, disjoint reservations, retained shortage and sequential return", () => {
  const h = setup(), r = h.create(4); h.review(r, 3);
  assert.equal(r.status, "partially_approved"); assert.equal(h.d.quantities(h.o, 101).available_quantity, 2);
  h.receipt(r, 2);
  assert.equal(h.d.quantities(h.o, 101).available_quantity, 2);
  assert.equal(h.d.refund(h.o, r, staff, h.refundBody(r), randomUUID()).status, 200);
  assert.deepEqual(h.d.quantities(h.o, 101), { available_quantity: 2, open_reserved_quantity: 0, closed_retained_quantity: 3, received_unrefunded_quantity: 0, refunded_quantity: 2 });
  assert.equal(h.create(2).reference, "RF-10517-R2");
  assert.equal(h.d.effects.filter(e => e.kind === "odoo_return_receipt").length, 1);
});
test("same-key replay precedes stale versions, payload conflict and authorization precede replay", () => {
  const h = setup(), r = h.create(), body = h.versions(r), key = randomUUID();
  const first = h.d.cancel(h.o, r, customer, body, key);
  assert.deepEqual(h.d.cancel(h.o, r, customer, body, key), first);
  assert.throws(() => h.d.cancel(h.o, r, customer, { ...body, expected_order_version: 99 }, key), { code: "IDEMPOTENCY_CONFLICT" });
  assert.throws(() => h.d.cancel(h.o, r, { ...customer, country: "AE" }, body, key), { code: "ORDER_NOT_FOUND" });
  assert.equal(h.d.quantities(h.o, 101).available_quantity, 5);
});
test("review wins cancellation conflict; excessive receipt and stale versions leave state untouched", () => {
  const h = setup(), r = h.create(), stale = h.versions(r); h.review(r);
  assert.equal(h.d.cancel(h.o, r, customer, stale, randomUUID()).body.code, "INVALID_TRANSITION");
  const body = { ...h.versions(r), lines: [{ order_line_id: 101, sellable_quantity: 3, damaged_quantity: 0, nonmatching_quantity: 0, evidence: [] }], note: null };
  assert.equal(h.d.receipt(h.o, r, staff, body, randomUUID()).body.code, "INVALID_QUANTITY");
  assert.equal(r.status, "approved"); assert.equal(r.receipt_confirmed_at, null);
  assert.equal(h.d.receipt(h.o, r, staff, { ...body, ...stale }, randomUUID()).body.code, "STALE_RESOURCE_VERSION");
});
test("unknown outcome blocks new execution; trusted reconciliation settles frozen attempt once", () => {
  const h = setup({ outcomes: () => "unknown" }), r = h.create(); h.review(r); h.receipt(r);
  const body = h.refundBody(r), key = randomUUID(), result = h.d.refund(h.o, r, staff, body, key);
  assert.equal(result.status, 202); assert.equal(h.o.settlements.length, 0);
  assert.equal(h.d.refund(h.o, r, staff, h.refundBody(r), randomUUID()).body.code, "REFUND_RECONCILIATION_REQUIRED");
  const reconcileBody = h.versions(r), reconcileKey = randomUUID();
  const settled = h.d.reconcileAttempt(h.o, r, staff, reconcileBody, reconcileKey, result.body.data.attempt_id);
  assert.equal(settled.status, 200); assert.equal(r.status, "refunded");
  assert.deepEqual(h.d.reconcileAttempt(h.o, r, staff, reconcileBody, reconcileKey, result.body.data.attempt_id), settled);
  assert.equal(h.o.settlements.length, 1); assert.equal(r.attempts.length, 1);
  assert.deepEqual(h.d.refund(h.o, r, staff, body, key), result);
});
test("definitive failure allows explicit fresh attempt", () => {
  let outcome = "failed";
  const h = setup({ outcomes: () => outcome }), r = h.create(); h.review(r); h.receipt(r);
  assert.equal(h.d.refund(h.o, r, staff, h.refundBody(r), randomUUID()).status, 502);
  assert.equal(r.status, "received"); assert.equal(h.o.settlements.length, 0);
  outcome = "succeeded";
  assert.equal(h.d.refund(h.o, r, staff, h.refundBody(r), randomUUID()).status, 200);
  assert.equal(h.o.settlements.length, 1); assert.equal(r.attempts.length, 2);
});
test("financial cap rejection records one alert, no attempt or settlement, preserves lifecycle", () => {
  const h = setup(), r = h.create(); h.review(r); h.receipt(r); h.o.paid_total = "100.00";
  const body = h.refundBody(r), key = randomUUID(), v = h.versions(r);
  const result = h.d.refund(h.o, r, staff, body, key);
  assert.equal(result.body.code, "FINANCIAL_CAP_EXCEEDED");
  assert.deepEqual(h.d.refund(h.o, r, staff, body, key), result);
  assert.equal(r.attempts.length, 0); assert.equal(h.o.settlements.length, 0); assert.equal(r.status, "received");
  assert.deepEqual(h.versions(r), v); assert.equal(h.d.effects.filter(e => e.code === "FINANCIAL_CAP_EXCEEDED").length, 1);
});
test("all-excluded closure retains physical allocations; no zero-payment settlement", () => {
  const h = setup(), r = h.create(); h.review(r); h.receipt(r);
  const body = h.refundBody(r, [{ receipt_condition: "sellable", quantity: 2, reason_code: "used", reason_text: null }]);
  assert.equal(h.d.refund(h.o, r, staff, body, randomUUID()).body.code, "ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW");
  delete body.transfer_record;
  assert.equal(h.d.refund(h.o, r, staff, body, randomUUID(), true).status, 200);
  assert.equal(r.status, "rejected"); assert.equal(h.d.quantities(h.o, 101).available_quantity, 3);
});
test("approval expires once and releases reservation; deadline uses exclusive Riyadh midnight", () => {
  let now = clock;
  const h = setup({ now: () => now }), r = h.create(); h.review(r);
  now += 14 * 86400000; h.d.expire(h.o); h.d.expire(h.o);
  assert.equal(r.status, "cancelled"); assert.equal(r.cancellation_reason, "receipt_timeout");
  assert.equal(r.history.filter(e => e.status === "cancelled").length, 1);
  assert.equal(h.d.quantities(h.o, 101).available_quantity, 5);
  const order = referenceOrder({ now: Date.parse("2026-12-02T10:00:00Z") });
  assert.equal(order.window_closes_at, "2026-12-08T21:00:00.000Z");
});
