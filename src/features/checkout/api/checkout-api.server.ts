import "server-only";

import type { Locale } from "next-intl";

import { checkoutContractEndpoints } from "@/features/checkout/api/checkout-dto";
import { mapCheckoutPlaceResult } from "@/features/checkout/api/checkout-place-mapper";
import { mapCheckoutQuote } from "@/features/checkout/api/checkout-mapper";
import { parseCheckoutPlaceResponse } from "@/features/checkout/api/parse-checkout-place-dto";
import { CheckoutContractError, parseCheckoutQuoteResponse } from "@/features/checkout/api/parse-checkout-dto";
import { serializeCheckoutPlaceRequest } from "@/features/checkout/api/checkout-place-serializer";
import { serializeCheckoutQuoteRequest } from "@/features/checkout/api/checkout-serializer";
import type { CheckoutVerifyRequestDto } from "@/features/checkout/api/checkout-place-dto";
import type {
  CheckoutQuote,
  CheckoutQuoteRequest,
  CheckoutPlaceRequest,
  CheckoutPlaceResult,
  CheckoutVerifyRequest,
  CheckoutVerifyResult,
} from "@/features/checkout/types/checkout.types";
import { ApiError } from "@/lib/api/api-error";
import { serverApi } from "@/lib/api/server-api";
import { parseCheckoutPaymentMethodsResponse } from "@/features/checkout/api/parse-checkout-payment-methods-dto";
import type { CheckoutPaymentMethod } from "@/features/checkout/types/checkout.types";
import type { CheckoutPlaceDiagnostics } from "@/features/checkout/server/checkout-place-diagnostics";
import { createCheckoutPlaceDiagnostics } from "@/features/checkout/server/checkout-place-diagnostics";
import { isCheckoutPaymentCode } from "@/features/checkout/utils/checkout-payment-presentation";
import { parseCheckoutHostedPaymentResult } from "@/features/checkout/api/parse-checkout-verify-result";

export type CheckoutTransportIdentity =
  | { kind: "guest"; token: string }
  | { kind: "authenticated"; bearerToken: string };

function getIdentityHeaders(
  identity: CheckoutTransportIdentity,
): HeadersInit {
  return identity.kind === "authenticated"
    ? { Authorization: `Bearer ${identity.bearerToken}` }
    : { "X-Cart-Token": identity.token };
}

// Checkout supplies the server-resolved Cart identity. Discovery provides displayed
// options and BNPL availability; Laravel still validates eligibility at Place.
export async function getCheckoutPaymentMethods(
  identity: CheckoutTransportIdentity,
  locale: Locale,
  signal?: AbortSignal,
): Promise<readonly CheckoutPaymentMethod[]> {
  const payload = await serverApi.request<unknown>({
    locale,
    path: checkoutContractEndpoints.paymentMethods,
    method: "GET",
    headers: getIdentityHeaders(identity),
    signal,
  });
  const response = parseCheckoutPaymentMethodsResponse(payload);
  if (!response.success) {
    throw new ApiError({ status: 503, code: "payment-methods-unavailable", message: "Payment methods are unavailable." });
  }
  return Object.entries(response.data).map(([code, method]) => ({ code, ...method }));
}

export async function quoteCheckout(
  identity: CheckoutTransportIdentity,
  locale: Locale,
  input: CheckoutQuoteRequest,
  signal?: AbortSignal,
): Promise<CheckoutQuote> {
  if (identity.kind === "guest" && input.usePoints === 1) {
    throw new CheckoutContractError("request.usePoints", "an authenticated customer");
  }
  const serialized = serializeCheckoutQuoteRequest({ ...input, usePoints: input.usePoints ?? 0 });
  const body = new FormData();

  for (const [field, value] of Object.entries(serialized)) {
    body.append(field, value);
  }

  const payload = await serverApi.request<unknown, FormData>({ locale,
    path: checkoutContractEndpoints.quote,
    method: "POST",
    headers: {
      ...getIdentityHeaders(identity),
      "Accept-Language": locale,
    },
    body,
    signal,
  });
  const response = parseCheckoutQuoteResponse(payload);
  if (input.paymentMethod === "cod" && !response.data.cod) {
    throw new CheckoutContractError("response.data.cod", "COD eligibility for the selected method");
  }
  if (identity.kind === "authenticated" && input.usePoints === 1 && !response.data.totals.loyalty) {
    throw new CheckoutContractError("response.data.totals.loyalty", "a Loyalty quote");
  }

  if (!response.success) {
    throw new Error("The Checkout API returned an unsuccessful response.");
  }

  return mapCheckoutQuote(response.data);
}

export async function placeCheckout(
  identity: CheckoutTransportIdentity,
  locale: Locale,
  input: CheckoutPlaceRequest,
  signal?: AbortSignal,
  diagnostics?: CheckoutPlaceDiagnostics,
): Promise<CheckoutPlaceResult> {
  diagnostics?.stage("upstream-request");
  const serialized = serializeCheckoutPlaceRequest(input);
  const body = new FormData();
  for (const [field, value] of Object.entries(serialized)) {
    if (value !== undefined) body.append(field, value);
  }

  const payload = await serverApi.request<unknown, FormData>({ locale,
    path: checkoutContractEndpoints.place,
    onResponseStatus: diagnostics?.upstreamResponse,
    method: "POST",
    headers: {
      ...getIdentityHeaders(identity),
      "Accept-Language": locale,
    },
    body,
    signal,
  });
  diagnostics?.stage("upstream-response");
  if (
    typeof payload === "object" &&
    payload !== null &&
    !Array.isArray(payload) &&
    (payload as Record<string, unknown>).success === false
  ) {
    const data = (payload as Record<string, unknown>).data;
    throw new ApiError({
      // A success:false body is not the confirmed HTTP 409 no-order guarantee.
      status: 422,
      code: (payload as Record<string, unknown>).message === "أضف بريدك الإلكتروني في ملفك الشخصي للدفع عبر تابي أو تمارا."
         ? "checkout-email-required" : "checkout-rejected",
      details:
        typeof data === "object" && data !== null && !Array.isArray(data)
          ? data
          : undefined,
      message: "Checkout Place was rejected by the backend.",
    });
  }
  diagnostics?.stage("response-parsing");
  const response = parseCheckoutPlaceResponse(payload, diagnostics?.orderParsed);
  return mapCheckoutPlaceResult(response, diagnostics, input);
}

export async function verifyCheckoutOrder(
  locale: Locale,
  input: CheckoutVerifyRequest,
  signal?: AbortSignal,
): Promise<CheckoutVerifyResult> {
  const diagnostics = createCheckoutPlaceDiagnostics("verify");
  try {
    diagnostics.stage("upstream-request");
    const serialized: CheckoutVerifyRequestDto = {
      phone: input.phone,
      otp: input.otp,
    };
    const body = new FormData();
    body.append("phone", serialized.phone);
    body.append("otp", serialized.otp);

    const payload = await serverApi.request<unknown, FormData>({ locale,
      path: checkoutContractEndpoints.verifyOrder(input.orderNumber),
      onResponseStatus: diagnostics.upstreamResponse,
      method: "POST",
      headers: { "Accept-Language": locale },
      body,
      signal,
    });
    diagnostics.stage("response-parsing");
    const response = parseCheckoutPlaceResponse(payload, diagnostics.orderParsed);
    if (!response.success) {
      throw new Error("The Checkout Verify API returned an unsuccessful response.");
    }

    diagnostics.stage("result-mapping");
    if (response.data.order_number !== input.orderNumber) {
      throw new CheckoutContractError("response.data.order_number", "the requested order identity");
    }
    // A client-side consistency hint can only reject a result. It is never sent
    // upstream or used as payment authorization; all Laravel state checks follow.
    if (input.expectedPaymentMethod !== undefined && response.data.payment?.method !== input.expectedPaymentMethod) {
      throw new CheckoutContractError("response.data.payment.method", "the Place-confirmed payment method");
    }
    if (input.expectedPaymentMethod === undefined && response.data.status === "confirmed" && response.data.payment?.method !== "card") {
      throw new CheckoutContractError("response.data.payment.method", "the legacy Card payment method");
    }
    // Verify can clear the OTP flag while retaining pending_verification status.
    // Keep the earlier flag-retaining variant, but reject conflicting metadata.
    // This continuation is specific to Verify, not a paid or Place outcome.
    const verificationRequired = response.data.requires_verification;
    const metadataRequired = response.meta?.requires_verification;
    if (response.data.status === "pending_verification" && verificationRequired !== null &&
      (metadataRequired == null || metadataRequired === verificationRequired) &&
      (response.data.payment?.method === "card" ||
        (verificationRequired === false && typeof response.data.payment?.method === "string" && isCheckoutPaymentCode(response.data.payment.method))) &&
      response.data.payment?.status === "pending" && response.data.payment.paid_at === null && response.meta?.payment) {
      const handoff = response.meta.payment;
      return parseCheckoutHostedPaymentResult({
        kind: "hosted-payment-required", orderNumber: response.data.order_number, displayNumber: response.data.display_number,
        handoff: { paymentUrl: handoff.payment_url, chargeId: handoff.charge_id, expiresAt: handoff.expires_at },
      }, Date.now());
    }
    const result = mapCheckoutPlaceResult(response, diagnostics);
    diagnostics.stage("confirmation-check");
    if (response.data.status !== "confirmed" || result.kind !== "confirmed") {
      throw new Error("The Checkout Verify API did not return a confirmed order.");
    }
    return result;
  } catch (error) {
    diagnostics.failure(error);
    throw error;
  }
}
