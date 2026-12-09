import type { CustomerQuote, QuoteSelection, ReturnContext, ReturnReason } from "../api/partial-return-dto";

export type DraftLine = { quantity: number; reason: ReturnReason | ""; note: string; evidence: number[]; unresolved: boolean };
export type ReturnDraft = Record<number, DraftLine>;
export function selectionOf(draft: ReturnDraft): QuoteSelection[] {
  return Object.entries(draft).filter(([, l]) => l.quantity > 0 && l.reason).map(([id, l]) => ({ order_line_id: Number(id), quantity: l.quantity, reason_code: l.reason as ReturnReason })).sort((a, b) => a.order_line_id - b.order_line_id);
}
export function selectionIdentity(lines: QuoteSelection[]) { return JSON.stringify([...lines].sort((a, b) => a.order_line_id - b.order_line_id)); }
export function quoteMatches(quote: CustomerQuote | null, context: ReturnContext, draft: ReturnDraft) {
  return !!quote?.quote_token && quote.cap_passed && context.eligibility.can_create && quote.order_version === context.order_version && quote.currency === context.currency && selectionIdentity(quote.selection.lines) === selectionIdentity(selectionOf(draft));
}
export function validSaudiIban(value: string) {
  const iban = value.replace(/\s/g, "").toUpperCase();
  if (!/^SA\d{22}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + "2810" + iban.slice(2, 4);
  let remainder = 0; for (const digit of rearranged) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}
export function validateReturnDraft(context: ReturnContext, draft: ReturnDraft, bank: { iban: string; account_holder: string }) {
  const errors: Record<string, string> = {};
  if (!context.eligibility.can_create || context.financial_data_status !== "available") errors.form = "unavailable";
  if (!Object.values(draft).some(l => l.quantity > 0)) errors.form = "selectionRequired";
  for (const [id, row] of Object.entries(draft)) {
    if (!row.quantity) continue;
    const line = context.lines.find(l => l.order_line_id === Number(id));
    const rule = context.policy.reason_rules.find(r => r.code === row.reason);
    if (!line || !Number.isSafeInteger(row.quantity) || row.quantity < 1 || row.quantity > line.quantities.available_quantity) errors[id] = "quantityChanged";
    else if (!row.reason || !line.allowed_reason_codes.includes(row.reason) || !rule) errors[id] = "reasonRequired";
    else if (row.note.length > 500 || (rule.requires_note && !row.note.trim())) errors[id] = "noteRequired";
    else if (row.unresolved || row.evidence.length > 4 || (rule.requires_evidence && !row.evidence.length)) errors[id] = "evidenceRequired";
  }
  if (context.refund_method.kind === "bank_transfer") {
    if (!validSaudiIban(bank.iban)) errors.iban = "invalidIban";
    if (!bank.account_holder.trim() || bank.account_holder.length > 70 || /[\x00-\x1f\x7f]/.test(bank.account_holder)) errors.holder = "holderRequired";
  }
  return errors;
}
