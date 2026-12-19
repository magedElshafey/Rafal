import { hasLocale } from "next-intl";
import { parseCheckoutConflictTotals, type CheckoutConflictTotals } from "@/features/checkout/api/parse-checkout-conflict-totals";

import { parseCheckoutUnavailableLines } from "@/features/checkout/api/parse-checkout-dto";
import {
  CheckoutCartSessionError,
  CheckoutIdentityMismatchError,
  placeCurrentCheckout,
} from "@/features/checkout/server/checkout-boundary";
import { parseCheckoutPlaceRequest } from "@/features/checkout/server/parse-checkout-place-request";
import type { CheckoutUnavailableLine } from "@/features/checkout/types/checkout.types";
import { deleteGuestCartToken } from "@/features/cart/server/guest-cart-session";
import { getStoreRoute, routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api/api-error";
import { createCheckoutPlaceDiagnostics } from "@/features/checkout/server/checkout-place-diagnostics";

const PRIVATE_NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

function errorResponse(
  code: string,
  status: number,
  unavailableLines?: readonly CheckoutUnavailableLine[],
  totals?: CheckoutConflictTotals | null,
  message?: string,
) {
  return Response.json(
    { code, ...(unavailableLines ? { unavailableLines } : {}), ...(totals ? { totals } : {}), ...(message ? { message } : {}) },
    { status, headers: PRIVATE_NO_STORE_HEADERS },
  );
}

function unavailableLines(details: unknown): readonly CheckoutUnavailableLine[] {
  if (typeof details !== "object" || details === null || Array.isArray(details)) {
    return [];
  }
  const value = (details as Record<string, unknown>).unavailable_lines;
  if (value === undefined) return [];

  try {
    return parseCheckoutUnavailableLines(value).map((line) => ({
      cartItemId: line.cart_item_id,
      productName: line.product_name,
      requested: line.requested,
      available: line.available,
      variantTotalRequested: line.variant_total_requested,
    }));
  } catch {
    return [];
  }
}

export async function POST(request: Request) {
  const locale = new URL(request.url).searchParams.get("locale");
  if (!locale || !hasLocale(routing.locales, locale)) {
    return errorResponse("invalid-locale", 400);
  }

  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return errorResponse("invalid-input", 400);
  }
  const placeRequest = parseCheckoutPlaceRequest(value);
  if (!placeRequest) return errorResponse("invalid-input", 400);
  // Keep COD closed until amount-aware discovery and both Place/Verify outcomes are evidenced.
  if (placeRequest.paymentMethod === "cod") {
    return errorResponse("cod-unavailable", 422);
  }

  const diagnostics = createCheckoutPlaceDiagnostics();
  try {
    const result = await placeCurrentCheckout(
      locale,
      placeRequest,
      request.signal,
      diagnostics,
    );
    if (placeRequest.buyer.kind === "guest") {
      diagnostics.stage("guest-cookie-cleanup");
      try {
        await deleteGuestCartToken(getStoreRoute(locale).country);
      } catch (error) {
        diagnostics.failure(error);
        // The order already exists; cookie cleanup must not turn success into a retryable failure.
      }
    }
    diagnostics.stage("private-response");
    return Response.json(result, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (error) {
    diagnostics.failure(error);
    if (error instanceof CheckoutCartSessionError) {
      return errorResponse("cart-session-unavailable", 409);
    }
    if (error instanceof CheckoutIdentityMismatchError) {
      return errorResponse("identity-mismatch", 409);
    }
    if (error instanceof ApiError) {
      // Recognize only the supplied safe validation message, never relay arbitrary backend errors.
      // This private error does not establish that no order exists or unlock retries.
      if (error.code === "checkout-email-required" || error.message === "أضف بريدك الإلكتروني في ملفك الشخصي للدفع عبر تابي أو تمارا.") {
        return errorResponse("checkout-email-required", 422);
      }
      if (error.status === 401 || error.status === 403) {
        return errorResponse("unauthorized", 401);
      }
      const lines = unavailableLines(error.details);
      if (lines.length > 0) {
        return errorResponse("unavailable-lines", error.status === 409 ? 409 : 422, lines);
      }
      if (error.status === 409) {
        const details = error.details;
        const totals = details && typeof details === "object" && "totals" in details
          ? parseCheckoutConflictTotals(details.totals) : null;
        // The confirmed Place 409 contract guarantees no order was created.
        // Require validated financial details before allowing review and reconfirmation.
        return totals
          ? errorResponse("checkout-changed", 409, undefined, totals, error.message)
          : errorResponse("checkout-conflict-uncertain", 409);
      }
      if (error.status === 422) return errorResponse("checkout-rejected", 422);
    }
    return errorResponse("service-unavailable", 503);
  }
}
