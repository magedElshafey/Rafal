import type { CurrencyDto } from "@/lib/api/currency-dto";
import type { ProductVariantDto } from "@/features/products/api/product-dto";
import type { ProductVariantPricing } from "@/features/products/types/product-details.types";
import { legacyCatalogueCurrency } from "@/features/products/utils/catalogue-money";

export type ProductPricePresentation = {
  current: number;
  original: number | null;
  currentText: string;
  originalText: string | null;
  hasDiscount: boolean;
};

function compareDecimal(left: string, right: string): number {
  const [leftWhole, leftFraction = ""] = left.split(".");
  const [rightWhole, rightFraction = ""] = right.split(".");
  const places = Math.max(leftFraction.length, rightFraction.length);
  const a = BigInt(leftWhole + leftFraction.padEnd(places, "0"));
  const b = BigInt(rightWhole + rightFraction.padEnd(places, "0"));
  return a < b ? -1 : a > b ? 1 : 0;
}

export function getVariantPricePresentation(
  variant: Pick<
    ProductVariantDto,
    | "discounted_price"
    | "discounted_price_incl_vat"
    | "effective_price"
    | "effective_price_incl_vat"
  >,
): ProductPricePresentation {
  const originalText = variant.effective_price_incl_vat ?? variant.effective_price;
  // A VAT-exclusive discount cannot be compared with a VAT-inclusive original.
  const discountedSource = variant.effective_price_incl_vat === null
    ? variant.discounted_price
    : variant.discounted_price_incl_vat;
  const discounted = discountedSource !== null && compareDecimal(discountedSource, originalText) < 0
    ? discountedSource : null;

  return {
    current: Number(discounted ?? originalText),
    original: discounted === null ? null : Number(originalText),
    currentText: discounted ?? originalText,
    originalText: discounted === null ? null : originalText,
    hasDiscount: discounted !== null,
  };
}

export function selectLowestDisplayPriceVariant(
  variants: readonly ProductVariantDto[],
): ProductVariantDto | null {
  let selectedVariant: ProductVariantDto | null = null;
  let selectedPrice: string | null = null;

  for (const variant of variants) {
    const { currentText } = getVariantPricePresentation(variant);
    if (selectedPrice === null || compareDecimal(currentText, selectedPrice) < 0) {
      selectedVariant = variant;
      selectedPrice = currentText;
    }
  }

  return selectedVariant;
}

export function mapVariantPrice(
  variant: ProductVariantDto,
  discountPercentage: number | null,
  discountEndsAt: string | null,
  currency = legacyCatalogueCurrency,
  currencyDetails?: CurrencyDto,
): ProductVariantPricing {
  const price = getVariantPricePresentation(variant);
  return {
    current: { amount: price.current, currency, amountText: price.currentText, ...(currencyDetails && { currencyDetails }) },
    compareAt:
      price.original === null
        ? null
        : { amount: price.original, currency, amountText: price.originalText!, ...(currencyDetails && { currencyDetails }) },
    promotion: price.hasDiscount
      ? { percentage: discountPercentage, endsAt: discountEndsAt }
      : null,
  };
}
