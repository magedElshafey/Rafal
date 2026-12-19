import type { CheckoutPlaceResponseDto } from "@/features/checkout/api/checkout-place-dto";
import type { CheckoutPlaceResult, CheckoutPlaceRequest } from "@/features/checkout/types/checkout.types";
import { parseCheckoutHostedPaymentResult } from "@/features/checkout/api/parse-checkout-hosted-payment";
import { normalizeCheckoutPayment } from "@/features/checkout/api/normalize-checkout-payment";
import { CheckoutContractError } from "@/features/checkout/api/parse-checkout-dto";
import { decideCheckoutPayment } from "@/features/checkout/utils/checkout-payment-decision";
import { isCheckoutPaymentCode } from "@/features/checkout/utils/checkout-payment-presentation";
import type { CheckoutPlaceDiagnostics } from "@/features/checkout/server/checkout-place-diagnostics";

export function mapCheckoutPlaceResult(
  response: CheckoutPlaceResponseDto,
  diagnostics?: CheckoutPlaceDiagnostics,
  request?: CheckoutPlaceRequest,
): CheckoutPlaceResult {
  const { data } = response;
  if (request?.usePoints === 1 && !data.loyalty) {
    throw new CheckoutContractError("response.data.loyalty", "the points-enabled order snapshot");
  }
  diagnostics?.stage("payment-normalization");
  const outcome = normalizeCheckoutPayment(response);
  diagnostics?.stage("result-mapping");
  const decision = decideCheckoutPayment(outcome, request?.buyer.kind === "authenticated" &&
    outcome.payment?.method === (request.paymentMethod ?? "card"));
  if (outcome.kind === "cod-confirmed" && (request?.buyer.kind !== "authenticated" || request.paymentMethod !== "cod")) {
    throw new CheckoutContractError("response.data.payment", "an authenticated COD Place result");
  }
  // Preserve the established legacy confirmation without classifying missing payment as paid.
  const legacyConfirmation = (!request || (request.paymentMethod ?? "card") === "card") &&
    response.success && !data.payment && !response.meta?.payment &&
    data.status === "confirmed" && data.requires_verification === false &&
    response.meta?.requires_verification !== true;
  diagnostics?.paymentDecision({
    orderStatus: data.status,
    paymentMethod: data.payment?.method,
    paymentStatus: data.payment?.status,
    paidAtPresent: data.payment?.paid_at != null,
    requiresVerification: data.requires_verification,
    outcomeKind: outcome.kind,
    decisionAction: decision.action,
    legacyConfirmation,
  });
  if (request && data.payment && data.payment.method !== (request.paymentMethod ?? "card")) {
    throw new CheckoutContractError("response.data.payment.method", "the submitted payment method");
  }
  const unsupportedAuthenticatedOtp = decision.action === "verify-otp" &&
    request?.buyer.kind === "authenticated" && data.payment != null && data.payment.method !== "card";
  if ((decision.action === "hold" || unsupportedAuthenticatedOtp) && !legacyConfirmation) {
    throw new CheckoutContractError("response.data", "a result supported by the existing Checkout flow");
  }
  if (decision.action === "hosted-payment" && outcome.kind === "hosted-payment-pending") {
    return parseCheckoutHostedPaymentResult({
      kind: "hosted-payment-required", orderNumber: data.order_number,
      displayNumber: data.display_number, handoff: outcome.handoff,
      loyalty: data.loyalty,
    }, Date.now());
  }
  const order = {
    ...(data.payment ? { payment: { method: data.payment.method, status: data.payment.status } } : {}),
    loyalty: data.loyalty,
    id: data.id,
    orderNumber: data.order_number,
    displayNumber: data.display_number,
    placedAt: data.placed_at,
    shippingAddress: {
      recipientName: data.shipping_address.recipient_name,
      recipientPhone: data.shipping_address.recipient_phone,
      city:
        data.shipping_address.city === null
          ? null
          : {
              id: data.shipping_address.city.id,
              name: data.shipping_address.city.name,
            },
      district: data.shipping_address.district,
      streetDetails: data.shipping_address.street_details,
    },
    money: {
      subtotal: data.money.subtotal,
      discountTotal: data.money.discount_total,
      shippingFee: data.money.shipping_fee,
      personalizationTotal: data.money.personalization_total,
      giftWrapFee: data.money.gift_wrap_fee,
      ...(data.money.vat !== undefined
        ? { taxableAmount: data.money.taxable_amount, vat: data.money.vat }
        : { vatAmount: data.money.vat_amount }),
      total: data.money.total,
      currency: data.money.currency,
    },
  };
  const verificationRequired = decision.action === "verify-otp";
  const paymentMethod = data.payment?.method;

  return verificationRequired
    ? {
        kind: "verification-required",
        ...order,
        ...(request?.buyer.kind !== "authenticated" &&
          paymentMethod !== undefined && isCheckoutPaymentCode(paymentMethod)
          ? { paymentMethod } : {}),
        verificationExpiresAt:
          data.verification_expires_at ??
          response.meta?.verification_expires_at ??
          null,
      }
    : { kind: "confirmed", ...order };
}
