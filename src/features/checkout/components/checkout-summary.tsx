import type { Locale } from "next-intl";
import type { ReactNode } from "react";

import { AppImage } from "@/components/ui/app-image";
import { ChevronDownIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { VariantAttributeValue } from "@/components/ui/variant-attribute-value";
import type { CartMoney } from "@/features/cart/types/cart.types";
import type { CheckoutQuote } from "@/features/checkout/types/checkout.types";
import type { CheckoutConflictTotals } from "@/features/checkout/api/parse-checkout-conflict-totals";
import { Link } from "@/i18n/navigation";
import { vatDisplayRounding, vatInclusiveAmount } from "@/lib/vat-presentation";

export type CheckoutSummaryItem = {
  id: string;
  imageSrc: string | null;
  lineTotal: CartMoney;
  name: string;
  personalizationText: string | null;
  productSlug: string;
  quantity: number;
  variantAttributes: readonly { key: string; label: string; value: string }[];
};

export type CheckoutSummaryCopy = {
  title: string;
  waiting: string;
  unavailable: string;
  subtotal: string;
  productDiscount: string;
  personalization: string;
  giftWrap: string;
  codFee: string;
  shipping: string;
  shippingPending: string;
  couponDiscount: string;
  affiliateDiscount: string;
  firstOrderDiscount: string;
  freeShippingPrice: string;
  amountDue: string;
  changed: string;
  retry: string;
  vat: string;
  rounding: string;
  total: string;
  quantity: string;
  personalizedWith: string;
  products: string;
};

type CheckoutSummaryProps = {
  copy: CheckoutSummaryCopy;
  hasDestination: boolean;
  isLoading: boolean;
  items: readonly CheckoutSummaryItem[];
  locale: Locale;
  placeAction?: ReactNode;
  loyaltyCard?: ReactNode;
  loyaltyLabels?: { applied: string; due: string };
  quote: CheckoutQuote | null;
  selectedShippingMethodId?: number | null;
  quoteConflict?: boolean;
  conflictTotals?: CheckoutConflictTotals | null;
  onRetry?: () => void;
};

function formatMoney(locale: Locale, amount: string, currency: string, vatRate?: string) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    useGrouping: false,
  }).format((vatRate === undefined ? amount : vatInclusiveAmount(amount, vatRate)) as `${number}`);
}

function isNonZero(value: string) {
  return Number(value) !== 0;
}

function SummaryRow({
  discount = false,
  label,
  value,
}: {
  discount?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="min-w-0">{label}</dt>
      <dd className={`min-w-0 break-words text-end ${discount ? "text-destructive" : "text-gray-1000"}`}>
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}

export function CheckoutSummary({
  copy,
  hasDestination,
  isLoading,
  items,
  locale,
  placeAction,
  loyaltyCard,
  loyaltyLabels,
  quote,
  selectedShippingMethodId,
  quoteConflict = false,
  conflictTotals,
  onRetry,
}: CheckoutSummaryProps) {
  const selectedShippingPrice = quote?.shippingOptions.find(option => option.id === selectedShippingMethodId)?.price;
  const rounding = quote ? vatDisplayRounding(quote.totals.total, quote.totals.vat.rate, quote.totals.currency,
    [quote.totals.subtotal, quote.totals.personalizationTotal, quote.totals.giftWrapFee, quote.totals.shippingFee ?? "0", quote.totals.codFee ?? "0"],
    [quote.totals.productDiscountTotal, quote.totals.firstOrderDiscountAmount ?? quote.totals.firstOrderDiscount?.amount ?? "0", quote.totals.couponDiscount, quote.totals.affiliateDiscount ?? "0"]) : null;
  return (
    <aside
      aria-labelledby="checkout-summary-title"
      aria-busy={isLoading || undefined}
      className="rounded-lg bg-gray-50 p-5 sm:p-6 lg:sticky lg:top-4"
    >
      <h2 id="checkout-summary-title" className="text-h3 font-bold text-gray-1000">
        {copy.title}
      </h2>

      <details className="group mt-5">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md font-medium text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
          <span>
            {copy.products} ({new Intl.NumberFormat(locale).format(items.length)})
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="max-h-[60dvh] overflow-y-auto pe-1 lg:max-h-80">
          <ul className="divide-y divide-gray-200">
            {items.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-4 sm:grid-cols-[4rem_minmax(0,1fr)_auto]"
              >
                <Link
                  href={`/products/${item.productSlug}`}
                  className="block self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <AppImage
                    src={item.imageSrc}
                    alt={item.name}
                    aspectRatio="1 / 1"
                    sizes="64px"
                    frameClassName="rounded-md"
                  />
                </Link>
                <div className="min-w-0">
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="type-body-sm font-medium text-gray-1000 hover:text-gold-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {item.name}
                  </Link>
                  <p className="mt-1 type-caption text-gray-500">
                    {copy.quantity}: <bdi>{item.quantity}</bdi>
                  </p>
                  {item.variantAttributes.length > 0 ? (
                    <dl className="mt-1 flex flex-wrap gap-x-2 type-caption text-gray-500">
                      {item.variantAttributes.map((attribute) => (
                        <div key={attribute.key} className="flex gap-1">
                          <dt>{attribute.label}:</dt>
                          <dd className="flex items-center">
                            <VariantAttributeValue
                              attributeKey={attribute.key}
                              attributeValue={attribute.value}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {item.personalizationText ? (
                    <p className="mt-1 type-caption text-gold-700">
                      {copy.personalizedWith}:{" "}
                      <bdi>{item.personalizationText}</bdi>
                    </p>
                  ) : null}
                </div>
                <strong className="col-start-2 type-body-sm text-gray-1000 sm:col-start-3 sm:row-start-1 sm:text-end">
                  <bdi>
                    {formatMoney(
                      locale,
                      item.lineTotal.amount,
                      item.lineTotal.currency,
                    )}
                  </bdi>
                </strong>
              </li>
            ))}
          </ul>
        </div>
      </details>
      {loyaltyCard}

      {isLoading ? (
        <div className="mt-5 space-y-4 border-t border-gray-200 pt-5">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex justify-between gap-6">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
          <Skeleton className="h-px w-full rounded-none" />
          <div className="flex justify-between gap-6">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-6 w-24" />
          </div>
          {loyaltyLabels ? <Skeleton className="h-16 w-full" /> : null}
        </div>
      ) : !quote ? (
        <div className="mt-5 space-y-3 border-t border-gray-200 pt-5 type-body-sm text-gray-500">
          <p role={quoteConflict ? "alert" : undefined}>{quoteConflict ? copy.changed : hasDestination ? copy.unavailable : copy.waiting}</p>
          {quoteConflict && conflictTotals?.currency ? <dl className="space-y-2">
            {conflictTotals.affiliate_discount !== undefined ? <SummaryRow label={copy.affiliateDiscount} value={`−${formatMoney(locale, conflictTotals.affiliate_discount, conflictTotals.currency)}`} discount /> : null}
            <SummaryRow label={copy.total} value={formatMoney(locale, conflictTotals.total, conflictTotals.currency)} />
          </dl> : null}
          {quoteConflict && onRetry && <Button variant="outline" onClick={onRetry}>{copy.retry}</Button>}
        </div>
      ) : (
        <>
          {quote.recoveredConflict ? <p role="status" className="mt-4 type-body-sm text-gray-700">{copy.changed}</p> : null}
          <dl className="mt-5 space-y-4 border-t border-gray-200 pt-5 type-body text-gray-600">
            <SummaryRow
              label={copy.subtotal}
              value={formatMoney(locale, quote.totals.subtotal, quote.totals.currency, quote.totals.vat.rate)}
            />
            {isNonZero(quote.totals.productDiscountTotal) ? (
              <SummaryRow
                label={copy.productDiscount}
                value={`−${formatMoney(locale, quote.totals.productDiscountTotal, quote.totals.currency, quote.totals.vat.rate)}`}
                discount
              />
            ) : null}
            {quote.totals.firstOrderDiscount && isNonZero(quote.totals.firstOrderDiscountAmount ?? quote.totals.firstOrderDiscount.amount) ? (
              <SummaryRow label={copy.firstOrderDiscount.replace("{percent}", quote.totals.firstOrderDiscount.percent)}
                value={`\u2212${formatMoney(locale, quote.totals.firstOrderDiscountAmount ?? quote.totals.firstOrderDiscount.amount, quote.totals.currency)}`} discount />
            ) : null}
            {isNonZero(quote.totals.personalizationTotal) ? (
              <SummaryRow
                label={copy.personalization}
                value={formatMoney(locale, quote.totals.personalizationTotal, quote.totals.currency, quote.totals.vat.rate)}
              />
            ) : null}
            {isNonZero(quote.totals.giftWrapFee) ? (
              <SummaryRow
                label={copy.giftWrap}
                value={formatMoney(locale, quote.totals.giftWrapFee, quote.totals.currency, quote.totals.vat.rate)}
              />
            ) : null}
            {quote.totals.codFee && isNonZero(quote.totals.codFee) ? (
              <SummaryRow label={copy.codFee} value={formatMoney(locale, quote.totals.codFee, quote.totals.currency, quote.totals.vat.rate)} />
            ) : null}
            <SummaryRow
              label={copy.shipping}
              value={
                selectedShippingPrice !== undefined
                  ? quote.totals.freeShippingByProducts && Number(selectedShippingPrice) === 0 ? copy.freeShippingPrice : formatMoney(locale, selectedShippingPrice, quote.totals.currency)
                  : quote.totals.shippingFee === null
                  ? copy.shippingPending
                  : formatMoney(
                      locale,
                      quote.totals.shippingFee,
                      quote.totals.currency,
                      quote.totals.vat.rate,
                    )
              }
            />
            {isNonZero(quote.totals.couponDiscount) ? (
              <SummaryRow
                label={copy.couponDiscount}
                value={`−${formatMoney(locale, quote.totals.couponDiscount, quote.totals.currency, quote.totals.vat.rate)}`}
                discount
              />
            ) : null}
            {quote.totals.affiliateDiscount !== undefined && isNonZero(quote.totals.affiliateDiscount) ? (
              <SummaryRow label={copy.affiliateDiscount} value={`\u2212${formatMoney(locale, quote.totals.affiliateDiscount, quote.totals.currency, quote.totals.vat.rate)}`} discount />
            ) : null}
            {isNonZero(quote.totals.vat.rate) ? <SummaryRow
              label={copy.vat.replace("{rate}", quote.totals.vat.rate)}
              value={formatMoney(locale, quote.totals.vat.amount, quote.totals.currency)}
            /> : null}
            {rounding ? <SummaryRow label={copy.rounding} value={formatMoney(locale, rounding, quote.totals.currency)} /> : null}
            {loyaltyLabels && quote.totals.loyalty ? <SummaryRow label={loyaltyLabels.applied} value={formatMoney(locale, quote.totals.loyalty.amountApplied, quote.totals.currency)} /> : null}
          </dl>
          <div className="mt-6 flex items-center justify-between gap-4 border-t border-gray-200 pt-5">
            <span className="type-body-lg font-medium text-gray-700">
              {copy.total}
            </span>
            <strong className="text-h3 text-gray-1000">
              <bdi>
                {formatMoney(locale, quote.totals.total, quote.totals.currency)}
              </bdi>
            </strong>
          </div>
          {quote.totals.amountDue != null ? (
            <dl className="mt-4 type-body-lg font-bold">
              <SummaryRow label={loyaltyLabels?.due ?? copy.amountDue} value={formatMoney(locale, quote.totals.amountDue, quote.totals.currency)} />
            </dl>
          ) : null}
        </>
      )}
      {placeAction ? <div className="mt-6">{placeAction}</div> : null}
    </aside>
  );
}
