import { ApiError } from "@/lib/api/api-error";
import { parseCheckoutConflictTotals } from "@/features/checkout/api/parse-checkout-conflict-totals";

// Only local preflight failures and validated backend conflicts unlock Place.
// Missing financial details retain the uncertain lock even on HTTP 409.
export function isDefinitivePrePlaceRejection(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 409 && (error.code === "order-total-updated" || error.code === "self-referral" || error.code === "checkout-changed")) {
    return parseCheckoutConflictTotals(error.details) !== null;
  }
  return (error.status === 409 && (error.code === "cart-session-unavailable" || error.code === "identity-mismatch")) ||
    (error.status === 400 && (error.code === "invalid-input" || error.code === "invalid-locale"));
}
