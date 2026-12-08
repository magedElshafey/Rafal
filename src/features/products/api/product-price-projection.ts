import type { ProductVariantDto } from "@/features/products/api/product-dto";
import type { ProductVariantPricing } from "@/features/products/types/product-details.types";
import { legacyCatalogueCurrency } from "@/features/products/utils/catalogue-money";

export type ProductPricePresentation = {
  current: number;
  original: number | null;
  hasDiscount: boolean;
};

export function getVariantPricePresentation(
  variant: Pick<
    ProductVariantDto,
    | "discounted_price"
    | "discounted_price_incl_vat"
    | "effective_price"
    | "effective_price_incl_vat"
  >,
): ProductPricePresentation {
  const original = Number(
    variant.effective_price_incl_vat ?? variant.effective_price,
  );
  const discountedSource =
    variant.discounted_price_incl_vat ?? variant.discounted_price;
  const candidate =
    discountedSource === null ? null : Number(discountedSource);
  const discounted = candidate !== null && candidate < original ? candidate : null;

  return {
    current: discounted ?? original,
    original: discounted === null ? null : original,
    hasDiscount: discounted !== null,
  };
}

export function selectLowestDisplayPriceVariant(
  variants: readonly ProductVariantDto[],
): ProductVariantDto | null {
  let selectedVariant: ProductVariantDto | null = null;
  let selectedPrice = Number.POSITIVE_INFINITY;

  for (const variant of variants) {
    const { current } = getVariantPricePresentation(variant);
    if (current < selectedPrice) {
      selectedVariant = variant;
      selectedPrice = current;
    }
  }

  return selectedVariant;
}

export function mapVariantPrice(
  variant: ProductVariantDto,
  discountPercentage: number | null,
  discountEndsAt: string | null,
  currency = legacyCatalogueCurrency,
): ProductVariantPricing {
  const price = getVariantPricePresentation(variant);
  return {
    current: { amount: price.current, currency },
    compareAt:
      price.original === null
        ? null
        : { amount: price.original, currency },
    promotion: price.hasDiscount
      ? { percentage: discountPercentage, endsAt: discountEndsAt }
      : null,
  };
}
