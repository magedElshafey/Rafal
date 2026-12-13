import { ApiError } from "@/lib/api/api-error";

// Only local preflight failures establish that Place never reached Laravel.
// An upstream 409 can arrive after an order was created, so it stays uncertain.
export function isDefinitivePrePlaceRejection(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return (error.status === 409 && (error.code === "cart-session-unavailable" || error.code === "identity-mismatch")) ||
    (error.status === 400 && (error.code === "invalid-input" || error.code === "invalid-locale"));
}
