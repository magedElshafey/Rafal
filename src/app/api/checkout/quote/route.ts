import { hasLocale } from "next-intl";

import { CheckoutCartSessionError, quoteCurrentCheckout } from "@/features/checkout/server/checkout-boundary";
import { parseCheckoutQuoteRequest } from "@/features/checkout/server/parse-checkout-quote-request";
import { routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api/api-error";
import { checkoutConflictKind } from "@/features/checkout/api/checkout-conflict-kind";
import { parseCheckoutConflictTotals, type CheckoutConflictTotals } from "@/features/checkout/api/parse-checkout-conflict-totals";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

function errorResponse(code: string, status: number, totals?: CheckoutConflictTotals | null) {
  return Response.json(
    { code, ...(totals ? { totals } : {}) },
    { status, headers: PRIVATE_NO_STORE_HEADERS },
  );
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

  const quoteRequest = parseCheckoutQuoteRequest(value);
  if (!quoteRequest) return errorResponse("invalid-input", 400);

  try {
    const quote = await quoteCurrentCheckout(
      locale,
      quoteRequest,
      request.signal,
    );
    return Response.json(quote, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof CheckoutCartSessionError) {
      return errorResponse("cart-session-unavailable", 409);
    }
    if (error instanceof ApiError && error.status === 401) {
      return errorResponse("unauthorized", 401);
    }
    if (error instanceof ApiError && error.status === 409) {
      const details = error.details;
      const totals = details && typeof details === "object" && "totals" in details
        ? parseCheckoutConflictTotals(details.totals) : null;
      const kind = checkoutConflictKind(error.status, error.message);
      return errorResponse(kind && totals ? kind : "checkout-changed", 409, totals);
    }
    return errorResponse("service-unavailable", 503);
  }
}
