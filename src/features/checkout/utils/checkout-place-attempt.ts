import { ApiError } from "@/lib/api/api-error";

// Only local preflight failures and identified backend rejections unlock Place.
// Other upstream 409s can arrive after an order was created and stay uncertain.
export function isDefinitivePrePlaceRejection(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 409 && (error.code === "order-total-updated" || error.code === "self-referral")) {
    return error.details !== null && typeof error.details === "object";
  }
  return (error.status === 409 && (error.code === "cart-session-unavailable" || error.code === "identity-mismatch")) ||
    (error.status === 400 && (error.code === "invalid-input" || error.code === "invalid-locale"));
}
