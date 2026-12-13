import { createRuntimeValidators } from "@/lib/api/runtime-validation";

const invalid = () => new Error("Invalid partial return response.");
const { parseRecord: object, parseArray: array, parseString: string, parseBoolean: boolean, parseNullableString: nullable } = createRuntimeValidators(invalid);
const obj = (v: unknown) => object(v, "return");
const str = (v: unknown) => string(v, "return");
const bool = (v: unknown) => boolean(v, "return");
const nil = (v: unknown) => nullable(v, "return");
function integer(v: unknown, minimum = 0): number { if (typeof v !== "number" || !Number.isSafeInteger(v) || v < minimum) throw invalid(); return v; }
function money(v: unknown) { const s = str(v); if (!/^\d+\.\d{2}$/.test(s)) throw invalid(); return s; }
function timestamp(v: unknown) { const s = str(v); if (!s.endsWith("Z") || !Number.isFinite(Date.parse(s))) throw invalid(); return s; }
function enumeration<const T extends readonly string[]>(v: unknown, values: T): T[number] { if (!values.includes(str(v))) throw invalid(); return v as T[number]; }
function list<T>(v: unknown, parse: (v: unknown) => T): T[] { return array(v, "return").map(parse); }
function unique<T extends { order_line_id: number }>(rows: T[]) { if (new Set(rows.map(r => r.order_line_id)).size !== rows.length) throw invalid(); return rows; }
export const returnReasons = ["damaged", "not_as_described", "engraving_error", "no_longer_needed", "other"] as const;
export type ReturnReason = typeof returnReasons[number];
const reason = (v: unknown) => enumeration(v, returnReasons);
const identity = (r: Record<string, unknown>) => ({ order_id: integer(r.order_id, 1), order_number: str(r.order_number), country_code: enumeration(r.country_code, ["SA", "AE"]), currency: enumeration(r.currency, ["SAR", "AED"]) });
function method(v: unknown) { const r = obj(v); return { kind: enumeration(r.kind, ["original_payment", "bank_transfer"]), provider_label: nil(r.provider_label), masked_destination: nil(r.masked_destination) }; }
export function unwrapReturn(v: unknown): unknown { const r = obj(v); if (r.success !== true) throw invalid(); return r.data; }
export function parseReturnContext(v: unknown) {
  const r = obj(v), e = obj(r.eligibility), p = obj(r.policy);
  if (p.max_customer_files_per_line !== 4 || p.max_file_bytes !== 5000000) throw invalid();
  return { ...identity(r), order_version: integer(r.order_version, 1), original_warehouse_id: integer(r.original_warehouse_id, 1),
    delivered_at: r.delivered_at === null ? null : timestamp(r.delivered_at), window_closes_at: r.window_closes_at === null ? null : timestamp(r.window_closes_at),
    financial_data_status: enumeration(r.financial_data_status, ["available", "unavailable", "legacy_unverified"]),
    paid_total: money(r.paid_total), shipping_paid: money(r.shipping_paid), gift_wrap_paid: money(r.gift_wrap_paid),
    eligibility: { can_create: bool(e.can_create), window_open: bool(e.window_open), open_return_id: e.open_return_id === null ? null : integer(e.open_return_id, 1), blockers: list(e.blockers, str) },
    refund_method: method(r.refund_method),
    policy: { max_customer_files_per_line: 4, max_file_bytes: 5000000, review_business_days: p.review_business_days === null ? null : integer(p.review_business_days),
      reason_rules: list(p.reason_rules, v => { const rule = obj(v); return { code: reason(rule.code), requires_note: bool(rule.requires_note), requires_evidence: bool(rule.requires_evidence) }; }) },
    lines: unique(list(r.lines, v => { const l = obj(v), q = obj(l.quantities); return {
      order_line_id: integer(l.order_line_id, 1), name: str(l.name), image_url: nil(l.image_url), variant: nil(l.variant), engraving_text: nil(l.engraving_text), is_personalized: bool(l.is_personalized),
      purchased_quantity: integer(l.purchased_quantity, 1), delivered_quantity: integer(l.delivered_quantity), paid_line_amount: l.paid_line_amount === null ? null : money(l.paid_line_amount),
      quantities: { available_quantity: integer(q.available_quantity), refunded_quantity: integer(q.refunded_quantity) }, allowed_reason_codes: list(l.allowed_reason_codes, reason),
    }; })),
  };
}
export type ReturnContext = ReturnType<typeof parseReturnContext>;
export type QuoteSelection = { order_line_id: number; quantity: number; reason_code: ReturnReason };
export function parseCustomerQuote(v: unknown, snapshot = false) {
  const r = obj(v); if (r.stage !== "customer" || r.return_version !== null) throw invalid();
  return { stage: "customer" as const, order_version: integer(r.order_version, 1), quoted_at: timestamp(r.quoted_at), quote_token: snapshot ? null : str(r.quote_token),
    selection: { lines: unique(list(obj(r.selection).lines, v => { const l = obj(v); return { order_line_id: integer(l.order_line_id, 1), quantity: integer(l.quantity, 1), reason_code: reason(l.reason_code) }; })) },
    currency: enumeration(r.currency, ["SAR", "AED"]), amount: money(r.amount), vat: money(r.vat), cap_passed: bool(r.cap_passed),
    fees_eligibility: enumeration(r.fees_eligibility, ["confirmed", "conditional", "ineligible"]), method: method(r.method),
    fees: list(r.fees, v => { const f = obj(v); return { code: enumeration(f.code, ["shipping", "gift_wrap"]), amount: money(f.amount), vat: money(f.vat) }; }),
    lines: unique(list(r.lines, v => { const l = obj(v); return { order_line_id: integer(l.order_line_id, 1), quantity: integer(l.quantity), amount: money(l.amount), vat: money(l.vat) }; })),
  };
}
export type CustomerQuote = ReturnType<typeof parseCustomerQuote>;
export const returnStatuses = ["requested", "approved", "partially_approved", "received", "refunded", "rejected", "cancelled"] as const;
const status = (v: unknown) => returnStatuses.includes(str(v) as typeof returnStatuses[number]) ? str(v) : "unknown";
const nullableCount = (v: unknown) => v === null ? null : integer(v);
function legacy(r: Record<string, unknown>) {
  if (r.workflow_available !== false) throw invalid();
  return { contract_kind: "legacy_return_v0" as const, id: integer(r.id, 1), order_id: integer(r.order_id, 1), order_number: str(r.order_number), status: str(r.status), reason: str(r.reason), comment: nil(r.comment), decision_note: nil(r.decision_note), created_at: timestamp(r.created_at), updated_at: timestamp(r.updated_at), workflow_available: false as const };
}
function refundLine(v: unknown) { const l = obj(v); return { order_line_id: integer(l.order_line_id, 1), quantity: integer(l.quantity), amount: money(l.amount), vat: money(l.vat) }; }
function fee(v: unknown) { const f = obj(v); return { code: enumeration(f.code, ["shipping", "gift_wrap"]), amount: money(f.amount), vat: money(f.vat) }; }
export function parseCustomerReturn(v: unknown) {
  const r = obj(v);
  if (r.contract_kind === "legacy_return_v0") return legacy(r);
  if (r.contract_kind !== "partial_returns_v1") throw invalid();
  return { contract_kind: "partial_returns_v1" as const, ...identity(r), id: integer(r.id, 1), reference: str(r.reference),
    status: status(r.status), version: integer(r.version, 1), order_version: integer(r.order_version, 1), created_at: timestamp(r.created_at), updated_at: timestamp(r.updated_at),
    instructions: nil(r.instructions), cancellation_reason: r.cancellation_reason === null ? null : enumeration(r.cancellation_reason, ["customer_cancelled", "receipt_timeout"]),
    closure_reason: r.closure_reason === null ? null : enumeration(r.closure_reason, ["review_rejected", "all_received_excluded"]),
    receipt_confirmed_at: r.receipt_confirmed_at === null ? null : timestamp(r.receipt_confirmed_at),
    refund_progress: enumeration(r.refund_progress, ["not_started", "processing", "complete"]), method: method(r.method),
    capabilities: { can_cancel: bool(obj(r.capabilities).can_cancel) && r.status === "requested" },
    history: list(r.history, v => { const h = obj(v); return { status: status(h.status), occurred_at: timestamp(h.occurred_at) }; }),
    refund: r.refund === null ? null : (() => { const f = obj(r.refund); if (r.status !== "refunded") throw invalid(); return { amount: money(f.amount), vat: money(f.vat), refunded_at: timestamp(f.refunded_at), method: method(f.method), lines: unique(list(f.lines, refundLine)), fees: list(f.fees, fee) }; })(),
    submission_estimate: parseCustomerQuote(r.submission_estimate, true),
    lines: unique(list(r.lines, v => { const l = obj(v); return { order_line_id: integer(l.order_line_id, 1), requested_quantity: integer(l.requested_quantity, 1), reason_code: reason(l.reason_code),
      note: nil(l.note), approved_quantity: nullableCount(l.approved_quantity), rejected_quantity: nullableCount(l.rejected_quantity), rejection_reason: nil(l.rejection_reason), refunded_quantity: integer(l.refunded_quantity), refunded_amount: money(l.refunded_amount),
      receipt: l.receipt === null ? null : (() => { const q = obj(l.receipt); return { sellable_quantity: integer(q.sellable_quantity), damaged_quantity: integer(q.damaged_quantity), nonmatching_quantity: integer(q.nonmatching_quantity), missing_quantity: integer(q.missing_quantity) }; })(),
      exclusions: l.exclusions === null ? null : list(l.exclusions, v => { const e = obj(v); return { quantity: integer(e.quantity, 1), reason_code: enumeration(e.reason_code, ["used", "customer_damage", "nonmatching", "other"]), reason_text: nil(e.reason_text) }; }),
    }; })),
  };
}
export type CustomerReturn = ReturnType<typeof parseCustomerReturn>;
export function parseCustomerHistory(v: unknown) {
  const r = obj(v), m = obj(r.meta); unwrapReturn(r);
  const data = list(r.data, v => { const s = obj(v); if (s.contract_kind === "legacy_return_v0") return legacy(s);
    if (s.contract_kind !== "partial_returns_v1") throw invalid();
    return { contract_kind: "partial_returns_v1" as const, ...identity(s), id: integer(s.id, 1), reference: str(s.reference), status: status(s.status), version: integer(s.version, 1), created_at: timestamp(s.created_at), requested_quantity: integer(s.requested_quantity, 1), approved_quantity: nullableCount(s.approved_quantity), estimated_amount: money(s.estimated_amount), refunded_amount: money(s.refunded_amount) };
  });
  if (new Set(data.map(r => r.id)).size !== data.length) throw invalid();
  return { data, meta: { current_page: integer(m.current_page, 1), per_page: integer(m.per_page, 1), last_page: integer(m.last_page, 1), total: integer(m.total) } };
}
function currencyCode(value: unknown) {
  const code = str(value);
  if (!/^[A-Z]{3}$/.test(code)) throw invalid();
  return code;
}
function aggregateMoney(value: unknown) {
  const amount = str(value);
  if (!/^\d+\.\d{2,3}$/.test(amount)) throw invalid();
  return amount;
}
export function parseReturnAggregate(v: unknown) {
  const r = obj(v); return { order_version: integer(r.order_version, 1), label: enumeration(r.label, ["none", "processing", "partial", "full"]), open_return_id: r.open_return_id === null ? null : integer(r.open_return_id, 1), refunded_total: aggregateMoney(r.refunded_total), currency: currencyCode(r.currency), can_request_return: bool(r.can_request_return), window_closes_at: r.window_closes_at === null ? null : timestamp(r.window_closes_at) };
}
export function parseReturnLineAggregates(v: unknown) { return unique(list(v, v => { const r = obj(v); return { order_line_id: integer(r.order_line_id, 1), delivered_quantity: integer(r.delivered_quantity), received_quantity: integer(r.received_quantity), refunded_quantity: integer(r.refunded_quantity), refunded_amount: aggregateMoney(r.refunded_amount) }; })); }
export function parseReturnCommand(v: unknown) { const r = obj(v); return { return_id: integer(r.return_id, 1), order_id: integer(r.order_id, 1), reference: str(r.reference), order_version: integer(r.order_version, 1) }; }
export function parseReturnEvidence(v: unknown) {
  const r = obj(v); if (r.purpose !== "customer_request" || r.condition !== null) throw invalid();
  return { purpose: "customer_request" as const, condition: null, id: integer(r.id, 1), order_id: integer(r.order_id, 1), order_line_id: integer(r.order_line_id, 1), return_id: r.return_id === null ? null : integer(r.return_id, 1),
    media_type: enumeration(r.media_type, ["image/jpeg", "image/png", "image/heic"]), size_bytes: integer(r.size_bytes, 1), state: enumeration(r.state, ["uploaded", "attached"]), preview_supported: bool(r.preview_supported) };
}
export type ReturnEvidence = ReturnType<typeof parseReturnEvidence>;
export type CreateReturnInput = { expected_order_version: number; quote_token: string; lines: (QuoteSelection & { note: string | null; evidence_ids: number[] })[]; bank_details: { iban: string; account_holder: string } | null };
