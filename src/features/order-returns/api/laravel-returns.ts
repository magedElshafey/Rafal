export type Label = { value: string; label: string };
export type Eligibility = {
  can_request: boolean;
  blocked_reason: string | null;
  window_ends_at: string | null;
  review_days: number;
  lines: {
    order_item_id: number;
    product_name: string;
    image_url?: string | null;
    variant_attributes?: Record<string, string> | [];
    engraving_text?: string | null;
    delivered: number;
    returned: number;
    in_open_return: number;
    returnable: number;
    unit_paid_amount: string;
    engraved: boolean;
    engraved_notice?: string | null;
    allowed_reasons: Label[];
  }[];
};
export type Selection = { order_item_id: number; quantity: number };
export type Estimate = {
  currency: string;
  total: string;
  fees: string;
  fees_vat: string;
  vat: string;
  points: number;
  fees_note: boolean;
  refund_method: Label;
  lines: {
    order_item_id: number;
    units: number;
    amount: string;
    vat: string;
    points: number;
  }[];
};
export type CustomerReturn = {
  id: number;
  reference: string;
  order_number: string;
  status: Label;
  can_cancel?: boolean;
  instructions?: string | null;
  estimated_amount?: string | null;
  created_at?: string;
  step_tracker?: Partial<
    Record<
      "submitted" | "review" | "received" | "refunded",
      { reached: boolean; at: string | null }
    >
  >;
  items?: {
    order_item_id: number;
    product_name: string;
    image_url?: string | null;
    variant_attributes?: Record<string, string> | [];
    engraving_text?: string | null;
    photos?: string[];
    qty_requested: number;
    qty_approved?: number | null;
    qty_rejected?: number | null;
    rejection_reason?: string | null;
    reason?: Label;
    notes?: string | null;
  }[];
  refund?: {
    amount: string;
    currency: string;
    method?: Label | null;
    refunded_at?: string | null;
  } | null;
};
export function isCustomerReturn(value: unknown): value is CustomerReturn {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<CustomerReturn>;
  return (
    Number.isSafeInteger(row.id) &&
    Number(row.id) > 0 &&
    typeof row.reference === "string" &&
    !!row.reference &&
    typeof row.order_number === "string" &&
    !!row.order_number &&
    typeof row.status?.value === "string" &&
    typeof row.status.label === "string"
  );
}
export function returnRows(value: unknown, order?: string) {
  if (
    !Array.isArray(value) ||
    !value.every(
      (row) => isCustomerReturn(row) && (!order || row.order_number === order),
    )
  )
    throw new Error("Invalid return history");
  return value as CustomerReturn[];
}
export function estimateMatches(estimate: Estimate, selection: Selection[]) {
  return (
    !!estimate &&
    [estimate.total, estimate.vat, estimate.fees, estimate.fees_vat].every(
      (value) => typeof value === "string" && /^\d+(\.\d+)?$/.test(value),
    ) &&
    typeof estimate.currency === "string" &&
    !!estimate.currency &&
    Number.isSafeInteger(estimate.points) &&
    typeof estimate.refund_method?.label === "string" &&
    Array.isArray(estimate.lines) &&
    estimate.lines.length === selection.length &&
    selection.every((line) =>
      estimate.lines.some(
        (item) =>
          item.order_item_id === line.order_item_id &&
          item.units === line.quantity,
      ),
    )
  );
}
export const faultReasons = new Set([
  "damaged",
  "not_as_described",
  "engraving_error",
]);
export function isReturnLineReady(
  line: Eligibility["lines"][number],
  row: { quantity: number; reason: string; files: File[] },
) {
  return (
    Number.isInteger(row.quantity) &&
    row.quantity > 0 &&
    row.quantity <= line.returnable &&
    line.allowed_reasons.some((reason) => reason.value === row.reason) &&
    (!faultReasons.has(row.reason) || row.files.length > 0)
  );
}
export function validPhoto(file: File) {
  return (
    file.size > 0 &&
    file.size <= 5_000_000 &&
    (["image/jpeg", "image/png", "image/heic"].includes(file.type) ||
      (!file.type && /\.heic$/i.test(file.name)))
  );
}
