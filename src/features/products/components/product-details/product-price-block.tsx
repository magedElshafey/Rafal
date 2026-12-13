import type { Locale } from "next-intl";

import type { ProductVariantPricing } from "@/features/products/types/product-details.types";
import { PromotionCountdown } from "@/features/products/components/product-details/promotion-countdown";
import { formatProductMessage } from "@/features/products/utils/format-product-message";
import { catalogueMoneyFormatter } from "@/features/products/utils/catalogue-money";

type ProductPriceBlockProps = {
  locale: Locale;
  pricing: ProductVariantPricing;
  renderedAt: number;
  copy: {
    countdown: {
      days: string;
      expired: string;
      hours: string;
      label: string;
      minutes: string;
      seconds: string;
    };
    discountTemplate: string;
    promotion: string;
  };
};

export function ProductPriceBlock({
  copy,
  locale,
  pricing,
  renderedAt,
}: ProductPriceBlockProps) {
  const currency = catalogueMoneyFormatter(locale, pricing.current.currency, pricing.current.currencyDetails);
  const hasDiscount = pricing.compareAt !== null;
  const discountPercentage = pricing.promotion?.percentage ?? null;

  return (
    <div
      className={
        pricing.promotion
          ? "flex flex-wrap items-center justify-between gap-3"
          : "flex flex-wrap items-baseline gap-3"
      }
    >
      <div className="flex flex-wrap items-baseline gap-3">
        <strong className="text-display font-bold text-gray-900">
          <bdi>{currency.format(pricing.current.amountText ?? pricing.current.amount)}</bdi>
        </strong>
        {hasDiscount && pricing.compareAt ? (
          <del className="type-body text-gray-500">
            <bdi>{currency.format(pricing.compareAt.amountText ?? pricing.compareAt.amount)}</bdi>
          </del>
        ) : null}
        {discountPercentage !== null ? (
          <span className="rounded-full bg-destructive px-3 py-1 type-badge text-gray-0">
            {formatProductMessage(copy.discountTemplate, {
              percentage: discountPercentage,
            })}
          </span>
        ) : null}
      </div>
      {pricing.promotion ? (
        <div className="flex flex-col items-start gap-1 sm:items-end sm:text-end">
          <span className="type-ui-sm text-gold-700">{copy.promotion}</span>
          {pricing.promotion.endsAt ? (
            <PromotionCountdown
              key={pricing.promotion.endsAt}
              copy={copy.countdown}
              endsAt={pricing.promotion.endsAt}
              initialNow={renderedAt}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
