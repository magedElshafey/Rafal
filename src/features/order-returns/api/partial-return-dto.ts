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
export function parseCustomerReturn(v: unknown) {
  const r = obj(v);
  if (r.contract_kind === "legacy_return_v0") return { contract_kind: "legacy_return_v0" as const, id: integer(r.id, 1), order_number: str(r.order_number), status: str(r.status) };
  if (r.contract_kind !== "partial_returns_v1") throw invalid();
  return { contract_kind: "partial_returns_v1" as const, ...identity(r), id: integer(r.id, 1), reference: str(r.reference),
    status: enumeration(r.status, ["requested", "approved", "partially_approved", "received", "refunded", "rejected", "cancelled"]),
    submission_estimate: parseCustomerQuote(r.submission_estimate, true),
    lines: unique(list(r.lines, v => { const l = obj(v); return { order_line_id: integer(l.order_line_id, 1), requested_quantity: integer(l.requested_quantity, 1), reason_code: reason(l.reason_code) }; })),
  };
}
export function parseReturnCommand(v: unknown) { const r = obj(v); return { return_id: integer(r.return_id, 1), order_id: integer(r.order_id, 1), reference: str(r.reference), order_version: integer(r.order_version, 1) }; }
export function parseReturnEvidence(v: unknown) {
  const r = obj(v); if (r.purpose !== "customer_request" || r.condition !== null) throw invalid();
  return { purpose: "customer_request" as const, condition: null, id: integer(r.id, 1), order_id: integer(r.order_id, 1), order_line_id: integer(r.order_line_id, 1), return_id: r.return_id === null ? null : integer(r.return_id, 1),
    media_type: enumeration(r.media_type, ["image/jpeg", "image/png", "image/heic"]), size_bytes: integer(r.size_bytes, 1), state: enumeration(r.state, ["uploaded", "attached"]), preview_supported: bool(r.preview_supported) };
}
export type ReturnEvidence = ReturnType<typeof parseReturnEvidence>;
export type CreateReturnInput = { expected_order_version: number; quote_token: string; lines: (QuoteSelection & { note: string | null; evidence_ids: number[] })[]; bank_details: { iban: string; account_holder: string } | null };
