import type { CartSnapshot } from "@/features/cart/types/cart.types";
import { heldVariantQuantity, remainingProductCapacity } from "@/features/cart/utils/product-quantity";

export function getPdpCartLine(cart: CartSnapshot | undefined, productId: string, variantId: string | null, personalizable: boolean) {
  if (personalizable || variantId === null) return null;
  const matches = cart?.lines.filter((line) => line.product.id === productId && line.variant.id === variantId) ?? [];
  return matches.length === 1 && matches[0].personalization === null ? matches[0] : null;
}

export function getPdpCartLineCeiling(cart: CartSnapshot | undefined, projection: CartSnapshot | undefined, lineId: string, cityId: number | null, productLimit?: number) {
  const line = cart?.lines.find((item) => item.id === lineId);
  const available = projection?.lines.find((item) => item.id === lineId && item.variant.id === line?.variant.id)?.availability;
  const limit = cart?.maxCartItemQuantity;
  const effectiveLimit = productLimit ?? line?.product.maxOrderQuantity ?? limit;
  if (!cart || !line || cityId === null || available?.cityId !== cityId || !available.inStock || typeof effectiveLimit !== "number") return null;
  const productCapacity = remainingProductCapacity(cart, line.product.id, effectiveLimit, lineId);
  const variantCapacity = Math.max(0, available.available - heldVariantQuantity(cart, line.variant.id, lineId));
  return Math.min(productCapacity, variantCapacity);
}
