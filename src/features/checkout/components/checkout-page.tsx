"use client";

import { beginRecommendationTransition } from "@/features/cart/api/cart-recommendation-lifecycle";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations, type Locale } from "next-intl";
import { CheckoutLoyalty } from "@/features/checkout/components/checkout-loyalty";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { CartCoupon } from "@/features/cart/components/cart-coupon";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import type { Address } from "@/features/addresses/types/address.types";
import type { CartSnapshot } from "@/features/cart/types/cart.types";
import {
  currentCartQueryKeyRoot,
  currentCartQueryKey,
  currentCartQueryOptions,
  removeCurrentCartQueries,
} from "@/features/cart/api/cart-query";
import { checkoutQuoteQueryKey } from "@/features/checkout/api/checkout-query";
import { useBrowsingCity } from "@/features/location/components/browsing-city-provider";
import {
  CheckoutBuyerSection,
  type CheckoutBuyerCopy,
} from "@/features/checkout/components/checkout-buyer-section";
import {
  CheckoutDestinationSection,
  type CheckoutDestinationCopy,
} from "@/features/checkout/components/checkout-destination-section";
import {
  CheckoutGiftWrap,
  type CheckoutGiftWrapCopy,
} from "@/features/checkout/components/checkout-gift-wrap";
import {
  CheckoutShippingSection,
  type CheckoutShippingCopy,
} from "@/features/checkout/components/checkout-shipping-section";
import {
  CheckoutSummary,
  type CheckoutSummaryCopy,
  type CheckoutSummaryItem,
} from "@/features/checkout/components/checkout-summary";
import { useCheckoutQuote } from "@/features/checkout/hooks/use-checkout-quote";
import { useCheckoutPlace } from "@/features/checkout/hooks/use-checkout-place";
import type {
  CheckoutBuyer,
  CheckoutDestination,
  CheckoutGiftWrapConfig,
  CheckoutPlaceRequest,
  CheckoutQuoteRequest,
  CheckoutUnavailableLine,
} from "@/features/checkout/types/checkout.types";
import {
  storeCheckoutConfirmationHandoff,
  storeCheckoutVerificationHandoff,
  storeCheckoutPaymentHandoff,
} from "@/features/checkout/utils/checkout-handoff";
import { parseCheckoutHostedPaymentResult } from "@/features/checkout/api/parse-checkout-hosted-payment";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/api-error";
import { parseCheckoutConflictTotals } from "@/features/checkout/api/parse-checkout-conflict-totals";
import { CheckoutPaymentLoading, CheckoutPaymentRead, type CheckoutPaymentCopy } from "@/features/checkout/components/checkout-payment-section";
import { canSelectCheckoutPayment, canSubmitCheckoutPayment, legacyCheckoutPaymentMethod, type CheckoutPaymentCode } from "@/features/checkout/utils/checkout-payment-presentation";
import type { CheckoutPaymentDiscovery } from "@/features/checkout/types/checkout.types";
import { isDefinitivePrePlaceRejection } from "@/features/checkout/utils/checkout-place-attempt";

export type CheckoutPageCopy = {
  title: string;
  payment: CheckoutPaymentCopy;
  emptyCart: {
    title: string;
    description: string;
    action: string;
  };
  destination: CheckoutDestinationCopy;
  buyer: CheckoutBuyerCopy;
  giftWrap: CheckoutGiftWrapCopy;
  shipping: CheckoutShippingCopy;
  summary: CheckoutSummaryCopy;
  place: {
    submit: string;
    submitting: string;
    error: string;
    outcomeUnknown: string;
    orderCreated: string;
    checkoutChanged: string;
    selfReferral: string;
    emailRequired: string;
    unavailableTitle: string;
    unavailableDescription: string;
    backToCart: string;
  };
};

type CheckoutPageProps = {
  addresses: readonly Address[];
  addressesUnavailable: boolean;
  cartEmpty: boolean;
  copy: CheckoutPageCopy;
  paymentDiscovery: Promise<CheckoutPaymentDiscovery>;
  giftWrapConfig: CheckoutGiftWrapConfig | null;
  initialGift: CartSnapshot["gift"];
  initialCart: CartSnapshot;
  initialDestination: CheckoutDestination | null;
  isAuthenticated: boolean;
  locale: Locale;
  summaryItems: readonly CheckoutSummaryItem[];
  maxRedeemPercent?: number | null;
};

export function CheckoutPage({
  addresses,
  addressesUnavailable,
  cartEmpty,
  copy,
  paymentDiscovery,
  giftWrapConfig,
  initialGift,
  initialCart,
  initialDestination,
  isAuthenticated,
  locale,
  summaryItems,
  maxRedeemPercent = null,
}: CheckoutPageProps) {
  const loyaltyT = useTranslations("Common.checkoutPage.loyalty");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isChanging: cityTransitionLocked } = useBrowsingCity();
  const placeMutation = useCheckoutPlace(locale);
  const placeInFlightRef = useRef(false);
  const quoteInputsVersionRef = useRef(0);
  const couponPendingRef = useRef(false);
  const [couponPending, setCouponPending] = useState(false);
  const canonicalCart = useQuery({ ...currentCartQueryOptions(locale, null), initialData: initialCart, enabled: false });
  const [seededCart, setSeededCart] = useState<CartSnapshot | null>(null);
  useEffect(() => {
    queryClient.setQueryData(currentCartQueryKey(locale, null), initialCart);
    let active = true;
    queueMicrotask(() => { if (active) setSeededCart(initialCart); });
    return () => { active = false; };
  }, [initialCart, locale, queryClient]);
  const displayedCart = seededCart === initialCart ? canonicalCart.data ?? initialCart : initialCart;
  // Mount-local duplicate protection only; never a substitute for backend idempotency.
  const placeAttemptLockedRef = useRef(false);
  const recipientGiftPendingRef = useRef(false);
  const giftAddOnPendingRef = useRef(false);
  const [destination, setDestination] =
    useState<CheckoutDestination | null>(initialDestination);
  const [gift, setGift] = useState(initialGift);
  const [recipientGiftPending, setRecipientGiftPending] = useState(false);
  const [giftAddOnPending, setGiftAddOnPending] = useState(false);
  const [giftMessageDirty, setGiftMessageDirty] = useState(false);
  const [guestBuyer, setGuestBuyer] = useState<
    Extract<CheckoutBuyer, { kind: "guest" }> | null
  >(null);
  const [placeUnavailableLines, setPlaceUnavailableLines] = useState<
    readonly CheckoutUnavailableLine[]
  >([]);
  const [placeCompleted, setPlaceCompleted] = useState(false);
  const [placeOutcome, setPlaceOutcome] = useState<
    { kind: "unknown" } | { kind: "created"; orderNumber: string } | null
  >(null);
  // Only additional methods depend on the discovery snapshot that offered them.
  const [selectableDiscovery, setSelectableDiscovery] = useState<Promise<CheckoutPaymentDiscovery> | null>(null);
  const [selectedPaymentCode, setSelectedPaymentCode] = useState<CheckoutPaymentCode>(legacyCheckoutPaymentMethod);
  const [selectedPaymentDiscovery, setSelectedPaymentDiscovery] = useState<{ source: Promise<CheckoutPaymentDiscovery>; code: string; label: string; available: boolean } | null>(null);
  const [shippingMethodId, setShippingMethodId] = useState<number | null>(null);
  const [usePoints, setUsePoints] = useState<0 | 1>(0);
  const [reviewQuote, setReviewQuote] = useState(false);
  const [conflictFeedback, setConflictFeedback] = useState<string | null>(null);
  const [preparingPlace, setPreparingPlace] = useState(false);
  const request: CheckoutQuoteRequest | null = useMemo(() => destination
    ? {
        destination,
        usePoints: isAuthenticated ? usePoints : 0,
        ...(shippingMethodId === null ? {} : { shippingMethodId }),
      }
    : null, [destination, isAuthenticated, shippingMethodId, usePoints]);
  const quoteQuery = useCheckoutQuote(locale, request);
  const couponRequestRef = useRef(request);
  useEffect(() => { couponRequestRef.current = request; }, [request]);
  const retryQuote = () => {
    if (quoteQuery.error instanceof ApiError && quoteQuery.error.status === 409 && parseCheckoutConflictTotals(quoteQuery.error.details)) {
      removeCurrentCartQueries(queryClient);
    }
    void quoteQuery.refetch();
  };

  const setRecipientGiftMutationPending = (pending: boolean) => {
    if (pending) quoteInputsVersionRef.current++;
    recipientGiftPendingRef.current = pending;
    setRecipientGiftPending(pending);
  };

  const setGiftAddOnMutationPending = (pending: boolean) => {
    if (pending) quoteInputsVersionRef.current++;
    giftAddOnPendingRef.current = pending;
    setGiftAddOnPending(pending);
  };

  const invalidateTarget = (nextRequest: CheckoutQuoteRequest) => {
    void queryClient.invalidateQueries({
      queryKey: checkoutQuoteQueryKey(locale, nextRequest),
      exact: true,
      refetchType: "none",
    });
  };

  const commitDestination = (nextDestination: CheckoutDestination | null) => {
    if (couponPendingRef.current) return;
    quoteInputsVersionRef.current++;
    // Editing a delivery draft must not leave the old address eligible for Place.
    if (nextDestination) invalidateTarget({ destination: nextDestination, usePoints });
    setShippingMethodId(null);
    setDestination(nextDestination);
    setPlaceUnavailableLines([]);
    placeMutation.reset();
  };

  const selectShipping = (nextShippingMethodId: number) => {
    if (!destination || couponPendingRef.current) return;
    quoteInputsVersionRef.current++;
    invalidateTarget({
      destination,
      shippingMethodId: nextShippingMethodId,
      usePoints,
    });
    setShippingMethodId(nextShippingMethodId);
    setPlaceUnavailableLines([]);
    placeMutation.reset();
  };

  const persistGiftDestination = (nextGift: CartSnapshot["gift"]) => {
    const recipient = nextGift.recipient;
    if (!nextGift.isGift || !recipient) return;

    setGift(nextGift);
    commitDestination({
      kind: "gift-recipient",
      recipient: {
        recipientName: recipient.name,
        recipientPhone: recipient.phone,
        cityId: recipient.city.id,
        district: recipient.district,
        streetDetails: recipient.streetDetails,
      },
    });
  };

  const persistGiftAddOn = async (
    nextGift: CartSnapshot["gift"],
    refreshQuote: boolean,
  ) => {
    setGift(nextGift);
    setPlaceUnavailableLines([]);
    placeMutation.reset();
    if (!refreshQuote || !destination) return;

    const inputsVersion = quoteInputsVersionRef.current;
    const refreshed = await quoteQuery.refetch();
    if (inputsVersion !== quoteInputsVersionRef.current) return;
    if (
      refreshed.isSuccess &&
      shippingMethodId !== null &&
      !refreshed.data.shippingOptions.some(
        (option) => option.id === shippingMethodId,
      )
    ) {
      invalidateTarget({ destination, usePoints });
      setShippingMethodId(null);
    }
  };

  if (cartEmpty) {
    return (
      <div>
        <h1 className="text-h1 font-bold text-gray-1000">{copy.title}</h1>
        <ErrorState
          className="mt-6 py-12"
          title={copy.emptyCart.title}
          description={copy.emptyCart.description}
          action={
            <Link
              href="/cart"
              className="inline-flex h-11 items-center justify-center rounded-md bg-gray-1000 px-5 type-body font-medium text-gray-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {copy.emptyCart.action}
            </Link>
          }
        />
      </div>
    );
  }

  const hasDestination = destination !== null;
  const quoteLoading =
    hasDestination && (quoteQuery.isPending || quoteQuery.isFetching);
  const quoteUsable =
    hasDestination &&
    quoteQuery.isSuccess &&
    !quoteQuery.isFetching;
  const quote = quoteUsable ? quoteQuery.data : null;
  const quoteError =
    hasDestination &&
    !quoteLoading &&
    quoteQuery.isError;
  const selectedShippingOption =
    shippingMethodId === null
      ? null
      : quote?.shippingOptions.find(
          (option) => option.id === shippingMethodId,
        ) ?? null;
  const buyer: CheckoutBuyer | null = isAuthenticated
    ? { kind: "authenticated" }
    : guestBuyer;
  const placeRequest: CheckoutPlaceRequest | null =
    destination && shippingMethodId !== null && buyer && quote
      ? { destination, shippingMethodId, buyer, expectedTotal: quote.totals.total, usePoints: isAuthenticated ? usePoints : 0, paymentMethod: selectedPaymentCode }
      : null;
  const paymentReady = canSubmitCheckoutPayment(selectedPaymentCode, selectedPaymentDiscovery?.source === paymentDiscovery && selectedPaymentDiscovery.code === selectedPaymentCode, selectedPaymentDiscovery?.available === true);
  // Mutation error state can arrive before placeOrder records the outcome.
  const uncertainPlaceError =
    placeMutation.isError &&
    !isDefinitivePrePlaceRejection(placeMutation.error);
  const otherPlaceRequirementsMet = Boolean(
    !preparingPlace &&
    (!isAuthenticated || (usePoints === 0
      ? !quote?.totals.loyalty || (quote.totals.loyalty.pointsUsed === 0 && Number(quote.totals.loyalty.amountApplied) === 0)
      : !!quote?.totals.loyalty && Number(quote.totals.amountDue) > 0 && quote.totals.loyalty.disabledReason === null && quote.totals.loyalty.usable > 0 && quote.totals.loyalty.pointsUsed > 0)) &&
    !cityTransitionLocked &&
      placeRequest &&
      quote &&
      quote.location.inCoverage &&
      quote.fulfillable &&
      selectedShippingOption &&
      !recipientGiftPending &&
      !giftAddOnPending &&
      !couponPending &&
      (!gift.isGift || !giftMessageDirty) &&
      placeUnavailableLines.length === 0 &&
      !placeCompleted &&
      placeOutcome === null &&
      !uncertainPlaceError &&
      !placeMutation.isPending,
  );

  const placeReady = otherPlaceRequirementsMet && paymentReady;
  const needsPaymentChoice = otherPlaceRequirementsMet && selectedPaymentDiscovery === null && selectableDiscovery === paymentDiscovery;

  const placeOrder = async () => {
    if (
      !placeReady ||
      !placeRequest ||
      cityTransitionLocked ||
      placeInFlightRef.current ||
      placeAttemptLockedRef.current ||
      recipientGiftPendingRef.current ||
      giftAddOnPendingRef.current
      || couponPendingRef.current
    ) return;
    placeInFlightRef.current = true;
    setPreparingPlace(true);
    setReviewQuote(false);
    setConflictFeedback(null);
    const submittedInputsVersion = quoteInputsVersionRef.current;
    const recommendationTransition = beginRecommendationTransition(queryClient);
    placeMutation.reset();
    let requestStarted = false;
    let createdOrderNumber: string | null = null;
    try {
      await recommendationTransition.ready;
      // Coupons and backend prices can change without local input changes.
      // Every explicit attempt must revalidate the quote the customer reviewed.
      const fresh = await quoteQuery.refetch();
      if (!fresh.isSuccess || submittedInputsVersion !== quoteInputsVersionRef.current) return;
      if (JSON.stringify({ ...fresh.data, recoveredConflict: undefined }) !== JSON.stringify({ ...quote, recoveredConflict: undefined })) {
        setReviewQuote(true);
        return;
      }
      if (submittedInputsVersion !== quoteInputsVersionRef.current || recipientGiftPendingRef.current || giftAddOnPendingRef.current) return;
      requestStarted = true;
      placeAttemptLockedRef.current = true;
      const result = await placeMutation.mutateAsync({ ...placeRequest, expectedTotal: fresh.data.totals.total });
      // Keep the browser protocol narrow until pending-order cleanup is agreed.
      if (result.kind !== "verification-required" && result.kind !== "confirmed" && result.kind !== "hosted-payment-required") {
        throw new Error("Unsupported Checkout result.");
      }
      createdOrderNumber = result.orderNumber;
      setPlaceOutcome({ kind: "created", orderNumber: result.orderNumber });
      if (result.kind === "hosted-payment-required") {
        if (!isAuthenticated) throw new Error("Unsupported Checkout result.");
        const validated = parseCheckoutHostedPaymentResult(result, Date.now());
        if (!storeCheckoutPaymentHandoff(validated)) throw new Error("Checkout handoff unavailable.");
        // A pending hosted order does not establish that Laravel consumed the cart.
        setPlaceCompleted(true);
        window.location.assign(validated.handoff.paymentUrl);
        return;
      }
      try {
        await queryClient.cancelQueries({ queryKey: currentCartQueryKeyRoot });
      } catch {
        // A confirmed Place result must never become a retryable Place failure.
      }
      removeCurrentCartQueries(queryClient);
      setPlaceCompleted(true);
      const encodedOrderNumber = encodeURIComponent(result.orderNumber);
      if (result.kind === "verification-required") {
        const stored = storeCheckoutVerificationHandoff(
          result,
          placeRequest.buyer.kind === "guest" ? placeRequest.buyer.phone : "",
        );
        if (!stored) throw new Error("Checkout handoff unavailable.");
        router.push(`/orders/${encodedOrderNumber}/verify`);
      } else {
        const stored = storeCheckoutConfirmationHandoff(result);
        if (!stored) throw new Error("Checkout handoff unavailable.");
        router.push(`/orders/${encodedOrderNumber}/confirmation`);
      }
    } catch (error) {
      if (requestStarted && createdOrderNumber === null) {
        if (isDefinitivePrePlaceRejection(error)) {
          placeAttemptLockedRef.current = false;
          if (error instanceof ApiError && (error.code === "order-total-updated" || error.code === "self-referral" || error.code === "checkout-changed")) {
            setConflictFeedback(error.code === "checkout-changed" ? error.message : error.code === "self-referral" ? copy.place.selfReferral : copy.summary.changed);
            setReviewQuote(true);
            removeCurrentCartQueries(queryClient);
            try { await quoteQuery.refetch(); } catch { /* Keep the quote unavailable for explicit retry. */ }
            placeMutation.reset();
          }
        } else {
          // Includes malformed successes and backend HTTP errors: neither proves
          // that no order exists. Edits/mutation.reset must not unlock this attempt.
          setPlaceOutcome({ kind: "unknown" });
        }
      }
      if (error instanceof ApiError && (error.code === "unavailable-lines" || (error.status === 409 && Array.isArray(error.details)))) {
        const lines = Array.isArray(error.details)
          ? error.details.filter(
              (line): line is CheckoutUnavailableLine =>
                typeof line === "object" && line !== null,
            )
          : [];
        setPlaceUnavailableLines(lines);
      }
    } finally {
      recommendationTransition.finish();
      placeInFlightRef.current = false;
      setPreparingPlace(false);
    }
  };

  return (
    <div>
      <h1 className="text-h1 font-bold text-gray-1000">{copy.title}</h1>
      <div
        dir="ltr"
        className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      >
        <div dir={locale.startsWith("ar") ? "rtl" : "ltr"} className="space-y-6">
          <CheckoutDestinationSection
            addresses={addresses}
            addressesUnavailable={addressesUnavailable}
            committedDestination={destination}
            copy={copy.destination}
            gift={gift}
            isAuthenticated={isAuthenticated}
            locale={locale}
            onCommit={commitDestination}
            giftMutationDisabled={couponPending || giftAddOnPending || cityTransitionLocked}
            onGiftPendingChange={setRecipientGiftMutationPending}
            onGiftPersisted={persistGiftDestination}
          />
          <CheckoutShippingSection
            copy={copy.shipping}
            hasDestination={hasDestination}
            isError={quoteError}
            isLoading={quoteLoading}
            locale={locale}
            onRetry={retryQuote}
            onSelect={selectShipping}
            quote={quote}
            selectedShippingMethodId={shippingMethodId}
          />
          {!isAuthenticated ? (
            <CheckoutBuyerSection
              copy={copy.buyer}
              committedBuyer={guestBuyer}
              onCommit={(nextBuyer) => {
                quoteInputsVersionRef.current++;
                setGuestBuyer(nextBuyer);
                setPlaceUnavailableLines([]);
                placeMutation.reset();
              }}
            />
          ) : null}
          <Suspense fallback={<CheckoutPaymentLoading copy={copy.payment} step={isAuthenticated ? "3" : "4"} />}>
            <CheckoutPaymentRead
              discovery={paymentDiscovery}
              onSelectableDiscovery={setSelectableDiscovery}
              copy={copy.payment}
              step={isAuthenticated ? "3" : "4"}
              selectedCode={paymentReady ? selectedPaymentCode : null}
              selectionInvalid={selectedPaymentDiscovery !== null && !paymentReady}
              onSelect={(code, available = true, label) => {
                if (canSelectCheckoutPayment(code, true, available)) {
                  quoteInputsVersionRef.current++;
                  setSelectedPaymentCode(code);
                  setSelectedPaymentDiscovery({ source: paymentDiscovery, code, label: label ?? code, available });
                }
              }}
            />
          </Suspense>
          <CheckoutGiftWrap
            config={giftWrapConfig}
            copy={copy.giftWrap}
            disabled={couponPending || recipientGiftPending || cityTransitionLocked}
            gift={gift}
            locale={locale}
            onMessageDirtyChange={dirty => { quoteInputsVersionRef.current++; setGiftMessageDirty(dirty); }}
            onPendingChange={setGiftAddOnMutationPending}
            onPersisted={persistGiftAddOn}
          />
          <CartCoupon
            availableCoupons={[]}
            coupon={displayedCart.coupon}
            currency={displayedCart.summary.total.currency}
            discoveryFailed={false}
            cityTransitionLocked={cityTransitionLocked || recipientGiftPending || giftAddOnPending || preparingPlace || placeMutation.isPending || placeOutcome !== null}
            locale={locale}
            onPendingChange={pending => { couponPendingRef.current = pending; setCouponPending(pending); }}
            onChanged={async () => {
              quoteInputsVersionRef.current++;
              placeMutation.reset();
              const nextRequest = couponRequestRef.current;
              if (nextRequest) await queryClient.invalidateQueries({ queryKey: checkoutQuoteQueryKey(locale, nextRequest), exact: true });
            }}
          />
        </div>
        <div dir={locale.startsWith("ar") ? "rtl" : "ltr"}>
          <CheckoutSummary
            quoteConflict={quoteError && quoteQuery.error instanceof ApiError && quoteQuery.error.status === 409}
            conflictTotals={quoteError && quoteQuery.error instanceof ApiError && quoteQuery.error.status === 409 ? parseCheckoutConflictTotals(quoteQuery.error.details) : null}
            onRetry={retryQuote}
            loyaltyLabels={isAuthenticated ? { applied: loyaltyT("tender"), due: loyaltyT("due") } : undefined}
            loyaltyCard={isAuthenticated ? <CheckoutLoyalty
              locale={locale}
              currency={quote?.totals.currency}
              loyalty={quote?.totals.loyalty}
              checked={usePoints === 1}
              loading={quoteLoading}
              locked={couponPending || cityTransitionLocked || recipientGiftPending || giftAddOnPending || preparingPlace || placeMutation.isPending || placeOutcome !== null}
              hasDestination={hasDestination}
              error={quoteError}
              maxRedeemPercent={maxRedeemPercent}
              onRetry={retryQuote}
              onChange={checked => {
                if (couponPendingRef.current || placeInFlightRef.current || placeAttemptLockedRef.current) return;
                quoteInputsVersionRef.current++;
                const next = checked ? 1 : 0;
                if (request) invalidateTarget({ ...request, usePoints: next });
                setUsePoints(next);
                placeMutation.reset();
              }}
            /> : null}
            copy={copy.summary}
            hasDestination={hasDestination}
            isLoading={quoteLoading}
            items={summaryItems}
            locale={locale}
            placeAction={
              <div>
                {isAuthenticated && quote?.totals.amountDue != null && Number(quote.totals.amountDue) === 0 ? <p id="checkout-loyalty-place-blocked" role="status" className="mb-3 type-body-sm text-gray-700">{loyaltyT("zeroDue")}</p> : null}
                {reviewQuote ? <p role="status" className="mb-3 type-body-sm text-gray-700">{conflictFeedback ?? loyaltyT("reviewQuote")}</p> : null}
                {placeMutation.error instanceof ApiError && placeMutation.error.code === "checkout-email-required" ? (
                  <p role="alert" className="mb-3 type-body-sm text-destructive">{copy.place.emailRequired}</p>
                ) : null}
                {placeOutcome !== null ? (
                  <p role="status" className="mb-3 type-body-sm text-gray-700">
                    {placeOutcome.kind === "unknown" ? copy.place.outcomeUnknown : (
                      <>{copy.place.orderCreated} <bdi>{placeOutcome.orderNumber}</bdi></>
                    )}
                  </p>
                ) : placeUnavailableLines.length > 0 ? (
                  <div
                    role="alert"
                    className="mb-4 rounded-md border border-destructive/20 bg-destructive/5 p-4"
                  >
                    <p className="type-body font-medium text-gray-1000">
                      {copy.place.unavailableTitle}
                    </p>
                    <p className="mt-1 type-body-sm text-gray-600">
                      {copy.place.unavailableDescription}
                    </p>
                    <ul className="mt-2 list-disc space-y-1 ps-5 type-body-sm text-destructive">
                      {placeUnavailableLines.map((line) => (
                        <li key={line.cartItemId}>
                          {line.productName[locale.startsWith("ar") ? "ar" : "en"]}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href="/cart"
                      className="mt-3 inline-flex min-h-11 items-center font-medium text-destructive underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {copy.place.backToCart}
                    </Link>
                  </div>
                ) : placeMutation.isError && !reviewQuote ? (
                  <p role="alert" className="mb-3 type-body-sm text-destructive">
                    {uncertainPlaceError ? copy.place.outcomeUnknown : copy.place.error}
                  </p>
                ) : null}
                {needsPaymentChoice && <p id="checkout-payment-hint" className="mb-3 type-body-sm text-gray-600">{copy.payment.chooseMethod}</p>}
                {paymentReady ? <p id="checkout-submitted-payment" className="mb-3 type-body-sm text-gray-600">
                  {copy.payment.submissionNotice.replace("{method}", selectedPaymentDiscovery?.label ?? copy.payment.selectionUnavailable)}
                </p> : null}
                <Button
                  size="lg"
                  aria-describedby={[needsPaymentChoice ? "checkout-payment-hint" : null, paymentReady ? "checkout-submitted-payment" : null, quote?.totals.amountDue != null && Number(quote.totals.amountDue) === 0 && isAuthenticated ? "checkout-loyalty-place-blocked" : null].filter(Boolean).join(" ") || undefined}
                  className="w-full"
                  disabled={!placeReady}
                  loading={preparingPlace || placeMutation.isPending}
                  loadingLabel={copy.place.submitting}
                  onClick={() => void placeOrder()}
                >
                  {copy.place.submit}
                </Button>
              </div>
            }
            quote={quote}
            selectedShippingMethodId={shippingMethodId}
          />
        </div>
      </div>
    </div>
  );
}
