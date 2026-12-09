// Development simulator US-160 authority. No HTTP, framework, clock or mutable state.
export class CalculationError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const invalid = () => { throw new CalculationError("HISTORICAL_FINANCIAL_DATA_UNAVAILABLE"); };
export function minor(value) {
  if (typeof value !== "string" || !/^\d{1,14}\.\d{2}$/.test(value)) invalid();
  return BigInt(value.replace(".", ""));
}
export function money(value) {
  if (typeof value !== "bigint" || value < 0n) invalid();
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}
export function halfUp(numerator, denominator) {
  if (numerator < 0n || denominator <= 0n) invalid();
  return (2n * numerator + denominator) / (2n * denominator);
}
function rate(value) {
  if (typeof value !== "string" || !/^(0|1)(\.\d{1,8})?$/.test(value)) invalid();
  const digits = value.split(".")[1]?.length ?? 0;
  const denominator = 10n ** BigInt(digits), numerator = BigInt(value.replace(".", ""));
  if (numerator > denominator) invalid();
  return [numerator, denominator];
}
export function inclusiveVat(amount, value) { const [n, d] = rate(value); return halfUp(amount * n, d + n); }
function integer(value, minimum = 0) { if (!Number.isSafeInteger(value) || value < minimum) invalid(); return BigInt(value); }
const sum = values => values.reduce((a, b) => a + b, 0n);

// Placement/backfill helpers accept historical gross amounts only. Never catalogue data.
export function allocateFixedDiscount(grossAmounts, discount) {
  const gross = grossAmounts.map(minor), total = sum(gross), value = minor(discount);
  if (!gross.length || value > total || total === 0n && value !== 0n) invalid();
  if (!total) return gross.map(() => "0.00");
  const allocations = gross.map(amount => halfUp(value * amount, total));
  const highest = gross.reduce((best, amount, i) => amount > gross[best] ? i : best, 0);
  allocations[highest] += value - sum(allocations);
  if (allocations.some((amount, i) => amount < 0n || amount > gross[i])) invalid();
  return allocations.map(money);
}
export function allocatePercentageDiscount(grossAmounts, historicalRate) {
  const [n, d] = rate(historicalRate);
  return grossAmounts.map(value => money(halfUp(minor(value) * n, d)));
}

/**
 * order: historical lines/fees/paid_total/currency and successful settlements.
 * selection: [{order_line_id, quantity, rafal_fault:boolean|null}].
 * Settlements retain per-line quantity, amount and confirmed fault, plus fees.
 * Cap failure is structured output; dispatch, replay and alerts are command-owned.
 */
export function calculateRefund(order, selection, stage = "final") {
  if (!["customer", "review", "final"].includes(stage) || !["SAR", "AED"].includes(order.currency) ||
      !Array.isArray(order.lines) || !order.lines.length || !Array.isArray(order.settlements) || !Array.isArray(selection)) invalid();
  const facts = new Map();
  for (const line of order.lines) {
    integer(line.order_line_id, 1);
    if (facts.has(line.order_line_id)) invalid();
    const n = integer(line.purchased_quantity, 1), delivered = integer(line.delivered_quantity);
    if (delivered > n) invalid();
    const paid = minor(line.paid_line_amount), discount = minor(line.allocated_discount);
    const gross = (minor(line.unit_price) + minor(line.engraving_unit_amount)) * n;
    if (gross < discount || gross - discount !== paid) invalid();
    rate(line.vat_rate);
    facts.set(line.order_line_id, { line, n, delivered, paid, quantity: 0n, refunded: 0n, allFault: true });
  }
  const fees = new Map();
  for (const code of ["shipping", "gift_wrap", "cod_fee"]) {
    const fee = order.fees?.[code];
    if (!fee) invalid();
    rate(fee.vat_rate);
    fees.set(code, { paid: minor(fee.amount), refunded: 0n, vat_rate: fee.vat_rate });
  }
  const paidTotal = minor(order.paid_total);
  // A separately authoritative collected balance can expose a cap conflict; do not clamp it.
  let priorTotal = 0n;
  for (const settlement of order.settlements) {
    if (!Array.isArray(settlement.lines) || !Array.isArray(settlement.fees)) invalid();
    const ids = new Set();
    for (const prior of settlement.lines) {
      const fact = facts.get(prior.order_line_id);
      if (!fact || ids.has(prior.order_line_id) || typeof prior.rafal_fault !== "boolean") invalid();
      ids.add(prior.order_line_id);
      const k = integer(prior.quantity, 1), amount = minor(prior.amount);
      if (fact.quantity + k > fact.delivered) invalid();
      const remainder = fact.paid - fact.refunded;
      const rounded = halfUp(fact.paid * k, fact.n);
      const expected = fact.quantity + k === fact.n ? remainder : rounded < remainder ? rounded : remainder;
      if (amount !== expected) invalid();
      fact.quantity += k; fact.refunded += amount; fact.allFault &&= prior.rafal_fault;
      priorTotal += amount;
    }
    const feeIds = new Set();
    for (const prior of settlement.fees) {
      const fee = fees.get(prior.code), amount = minor(prior.amount);
      if (!fee || prior.code === "cod_fee" || feeIds.has(prior.code) || fee.refunded || amount !== fee.paid ||
          ![...facts.values()].every(f => f.quantity === f.n && f.allFault)) invalid();
      feeIds.add(prior.code); fee.refunded = amount; priorTotal += amount;
    }
  }
  if (priorTotal > paidTotal) invalid();
  const historicalAllFault = [...facts.values()].every(f => f.allFault);
  const ids = new Set(), quoted = [];
  for (const item of selection) {
    const f = facts.get(item.order_line_id);
    if (!f || ids.has(item.order_line_id) || !Number.isSafeInteger(item.quantity) || item.quantity < 0 ||
        ![true, false, null].includes(item.rafal_fault)) throw new CalculationError("INVALID_QUANTITY");
    ids.add(item.order_line_id);
    const k = BigInt(item.quantity);
    if (f.quantity + k > f.delivered) throw new CalculationError("INVALID_QUANTITY");
    const remaining = f.paid - f.refunded, rounded = halfUp(f.paid * k, f.n);
    const amount = k === 0n ? 0n : f.quantity + k === f.n ? remaining : rounded < remaining ? rounded : remaining;
    quoted.push({ order_line_id: item.order_line_id, quantity: item.quantity, amount: money(amount), vat: money(inclusiveVat(amount, f.line.vat_rate)) });
    f.quantity += k;
    if (k > 0n) f.allFault &&= item.rafal_fault === true;
  }
  const complete = [...facts.values()].every(f => f.quantity === f.n);
  const allFault = [...facts.values()].every(f => f.allFault);
  const feeQuotes = [];
  const eligibility = complete && (allFault || stage === "customer" && historicalAllFault) ? stage === "final" && allFault ? "confirmed" : "conditional" : "ineligible";
  if (eligibility === "confirmed") for (const code of ["shipping", "gift_wrap"]) {
    const f = fees.get(code);
    if (f.paid && !f.refunded) feeQuotes.push({ code, amount: money(f.paid), vat: money(inclusiveVat(f.paid, f.vat_rate)) });
  }
  const amount = sum([...quoted, ...feeQuotes].map(line => minor(line.amount)));
  return { currency: order.currency, lines: quoted, fees: feeQuotes, amount: money(amount),
    vat: money(sum([...quoted, ...feeQuotes].map(line => minor(line.vat)))), prior_refunded_total: money(priorTotal),
    remaining_paid: money(paidTotal - priorTotal), cap_passed: amount <= paidTotal - priorTotal, fees_eligibility: eligibility };
}
