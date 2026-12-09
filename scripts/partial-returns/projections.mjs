import { calculateRefund, minor, money } from "./calculator.mjs";
import { OPEN, REASONS } from "./domain.mjs";
const pick = (value, keys) => Object.fromEntries(keys.split(" ").map(k => [k, value[k]]));
const total = values => values.reduce((a, b) => a + b, 0);
export function createProjections(d) {
  function context(o) {
    d.expire(o);
    const open = d.records(o).find(r => OPEN.has(r.status)), blockers = [];
    const window = !!o.window_closes_at && d.now() < Date.parse(o.window_closes_at);
    if (!window) blockers.push("RETURN_WINDOW_EXPIRED");
    if (open) blockers.push("OPEN_RETURN_EXISTS");
    if (o.legacy_active) blockers.push("LEGACY_WORKFLOW_UNSUPPORTED");
    if (o.financial_data_status !== "available") blockers.push("HISTORICAL_FINANCIAL_DATA_UNAVAILABLE");
    if (!o.lines.some(l => d.quantities(o, l.order_line_id).available_quantity > 0)) blockers.push("INVALID_QUANTITY");
    const financial = calculateRefund(o, []);
    return { ...pick(o, "order_id order_number order_version country_code currency original_warehouse_id delivered_at window_closes_at fulfillment_status financial_data_status paid_total"),
      refunded_total: financial.prior_refunded_total, remaining_paid: financial.remaining_paid,
      shipping_paid: o.fees.shipping.amount, gift_wrap_paid: o.fees.gift_wrap.amount, cod_fee_paid: o.fees.cod_fee.amount,
      lines: o.lines.map(l => ({ ...pick(l, "order_line_id product_id name image_url variant engraving_text is_personalized purchased_quantity delivered_quantity paid_line_amount engraving_unit_amount allocated_discount vat_rate"), quantities: d.quantities(o, l.order_line_id), allowed_reason_codes: l.is_personalized ? REASONS.slice(0, 3) : REASONS })),
      eligibility: { can_create: blockers.length === 0, blockers, open_return_id: open?.id ?? null, window_open: window }, refund_method: o.method,
      policy: { review_business_days: 2, auto_cancel_days: 14, max_customer_files_per_line: 4, max_file_bytes: 5000000,
        reason_rules: REASONS.map((code, i) => ({ code, requires_note: code === "other", requires_evidence: i < 3, suggested_rafal_fault: i < 3 })) } };
  }
  function capabilities(o, r, actor) {
    const has = p => actor.permissions?.includes(p), bank = r.method.kind !== "bank_transfer" || actor.bank && r.bank_details;
    return { can_review: !!has("returns.manage") && r.status === "requested",
      can_receive: !!has("returns.receive") && actor.warehouses.includes(o.original_warehouse_id) && ["approved", "partially_approved"].includes(r.status),
      can_quote_refund: r.status === "received", can_execute_refund: !!has("orders.refund") && !!bank && r.status === "received" && !r.attempts.some(a => a.status !== "failed"),
      can_reconcile: !!has("orders.refund") && r.attempts.some(a => a.reconciliation_required),
      can_close_without_refund: !!has("orders.refund") && r.status === "received" && !r.attempts.some(a => a.status !== "failed"),
      can_view_bank_details: !!has("orders.refund") && !!actor.bank && !!r.bank_details && r.status === "received" };
  }
  const warehouseOnly = actor => actor.kind === "staff" && !actor.permissions.some(p => ["returns.manage", "orders.refund"].includes(p));
  function detail(o, r, actor) {
    const base = { ...pick(r, "contract_kind id reference order_id order_number country_code currency version status created_at updated_at lines instructions cancellation_reason closure_reason receipt_confirmed_at refund refund_progress method history submission_estimate"),
      order_version: o.order_version, capabilities: { can_cancel: actor.kind !== "staff" && r.status === "requested", can_view_evidence: true } };
    if (actor.kind !== "staff") return structuredClone(base);
    const display = o.lines.map(l => pick(l, "order_line_id name image_url variant engraving_text purchased_quantity"));
    const caps = capabilities(o, r, actor), notes = (o.parcel_notes ?? []).filter(n => n.return_id === r.id);
    if (warehouseOnly(actor)) return { ...pick(base, "contract_kind id reference order_id order_number country_code version order_version status instructions cancellation_reason receipt_confirmed_at"),
      projection: "warehouse", original_warehouse_id: o.original_warehouse_id, order_lines: display.filter(l => r.lines.some(x => x.order_line_id === l.order_line_id)),
      receipt_evidence: r.receipt_evidence, receipt_note: r.receipt_note, parcel_notes: notes,
      lines: r.lines.map(l => ({ ...pick(l, "order_line_id approved_quantity receipt"), evidence_ids: l.approved_quantity > 0 ? l.evidence_ids : [] })), staff_capabilities: pick(caps, "can_receive can_quote_refund") };
    return { ...base, projection: "staff", original_warehouse_id: o.original_warehouse_id, order_lines: display,
      customer: { id: o.customer_id, display_name: "Synthetic buyer" }, review_estimate: r.review_estimate,
      receipt_evidence: r.receipt_evidence, receipt_note: r.receipt_note, parcel_notes: notes, audit: r.audit, staff_capabilities: caps,
      attempts: r.attempts.map(a => ({ ...pick(a, "id status created_at completed_at amount vat safe_code reconciliation_required"), transfer_record: actor.permissions.includes("orders.refund") ? a.transfer_record : null })) };
  }
  function summary(o, r, actor, warehouse = warehouseOnly(actor)) {
    const base = pick(r, "contract_kind id reference order_id order_number country_code currency status version created_at");
    const approved = r.lines[0].approved_quantity === null ? null : total(r.lines.map(l => l.approved_quantity));
    if (warehouse) return { ...pick(base, "contract_kind id reference order_id order_number country_code status version"), projection: "warehouse", original_warehouse_id: o.original_warehouse_id, approved_quantity: approved, approved_at: r.approved_at };
    return { ...base, requested_quantity: total(r.lines.map(l => l.requested_quantity)), approved_quantity: approved, estimated_amount: r.review_estimate?.amount ?? r.submission_estimate.amount,
      refunded_amount: r.refund?.amount ?? "0.00", ...(actor.kind === "staff" ? { projection: "staff", original_warehouse_id: o.original_warehouse_id, customer_display_name: "Synthetic buyer", approved_at: r.approved_at } : {}) };
  }
  function aggregate(o) {
    const c = context(o), quantities = c.lines.map(l => l.quantities);
    return { order_version: o.order_version, label: c.eligibility.open_return_id ? "processing" : quantities.every((q, i) => q.refunded_quantity === o.lines[i].purchased_quantity) ? "full" : quantities.some(q => q.refunded_quantity) ? "partial" : "none",
      open_return_id: c.eligibility.open_return_id, refunded_total: c.refunded_total, currency: o.currency, can_request_return: c.eligibility.can_create, window_closes_at: o.window_closes_at };
  }
  function order(o, dashboard = false) {
    const summary = aggregate(o);
    const fullyDelivered = o.lines.every(l => l.delivered_quantity === l.purchased_quantity);
    const lifecycle = summary.label === "full" ? "refunded" : fullyDelivered && !summary.open_return_id &&
      o.window_closes_at && d.now() >= Date.parse(o.window_closes_at) &&
      (o.method.kind !== "bank_transfer" || o.payment_collected === true) ? "completed" : o.fulfillment_status;
    const subtotal = o.lines.reduce((n, l) => n + minor(l.unit_price) * BigInt(l.purchased_quantity), 0n);
    const discounts = o.lines.reduce((n, l) => n + minor(l.allocated_discount), 0n);
    const personalization = o.lines.reduce((n, l) => n + minor(l.engraving_unit_amount) * BigInt(l.purchased_quantity), 0n);
    // Original invoice VAT is a placement fact; refund per-line VAT cannot rewrite it (P-16).
    const vat = minor(o.paid_vat);
    const base = { id: o.order_id, country_code: o.country_code, order_number: o.order_number, display_number: `#${o.order_number}`, status: lifecycle, customer_status: "completed", requires_verification: false,
      placed_at: o.delivered_at, items: o.lines.map(l => ({ id: l.order_line_id, product_id: l.product_id, product_name: l.name, variant_sku: `TEST-${l.order_line_id}`, variant_attributes: {}, quantity: l.purchased_quantity, unit_price: l.unit_price, discount_amount: l.allocated_discount, line_total: l.paid_line_amount })),
      gift: null, shipping_address: { recipient_name: "Synthetic buyer", recipient_phone: "", city: null, district: "Synthetic district", street_details: "Synthetic address" }, shipping_method: null,
      money: { subtotal: money(subtotal), discount_total: money(discounts), shipping_fee: o.fees.shipping.amount, personalization_total: money(personalization), gift_wrap_fee: o.fees.gift_wrap.amount,
        taxable_amount: money(minor(o.paid_total) - vat), vat: { rate: o.lines[0].vat_rate, amount: money(vat) }, total: o.paid_total, currency: o.currency },
      payment: { method: o.method.kind === "bank_transfer" ? "cash_on_delivery" : "mada", status: "paid", paid_at: o.delivered_at }, verification_expires_at: null,
      timeline: [{ step: "delivered", reached: true, reached_at: o.delivered_at }], can_cancel: false, can_reorder: true, can_request_return: summary.can_request_return,
      return_summary: summary, return_lines: o.lines.map(l => { const q = d.quantities(o, l.order_line_id); return { order_line_id: l.order_line_id, delivered_quantity: l.delivered_quantity,
        received_quantity: q.received_unrefunded_quantity + q.refunded_quantity, refunded_quantity: q.refunded_quantity,
        refunded_amount: money(o.settlements.flatMap(s => s.lines).filter(x => x.order_line_id === l.order_line_id).reduce((n, x) => n + minor(x.amount), 0n)) }; }) };
    if (!dashboard) return base;
    return { ...base, customer: { type: "registered", name: "Synthetic buyer", email: "buyer@example.invalid", phone: "" }, warehouse: { id: o.original_warehouse_id, name: "Synthetic warehouse" },
      items_count: o.lines.length, total: o.paid_total, currency: o.currency, payment_status: "paid", is_gift: false, coupon: null,
      money: { ...base.money, vat_amount: money(vat) }, payment: { ...base.payment, reference: o.tender_reference },
      status_history: [], allowed_transitions: [], cancelled_at: null, created_at: o.delivered_at, updated_at: o.delivered_at };
  }
  return { context, detail, summary, aggregate, order, capabilities, warehouseOnly };
}
