import type { CustomerReturn } from "../api/partial-return-dto";

export function returnProgress(record: Extract<CustomerReturn, { contract_kind: "partial_returns_v1" }>) {
  const history = new Set(record.history.map(h => h.status));
  return [true, history.has("approved") || history.has("partially_approved") || record.closure_reason === "review_rejected",
    record.receipt_confirmed_at !== null, record.status === "refunded" && record.refund !== null];
}

export function returnDestination(value: unknown, guest = false) {
  if (!value || typeof value !== "object") return null;
  const d = value as Record<string, unknown>;
  if (d.type !== "order_return" || typeof d.order_number !== "string" || !/^RF-[A-Za-z0-9-]+$/.test(d.order_number) || !Number.isSafeInteger(d.return_id) || Number(d.return_id) < 1 || !["SA", "AE"].includes(String(d.country_code))) return null;
  const order = encodeURIComponent(d.order_number), id = Number(d.return_id);
  return { country: d.country_code as "SA" | "AE", href: guest ? `/track-order?order=${order}&return_id=${id}` : `/account/orders/${order}?return_id=${id}#return-${id}` };
}
