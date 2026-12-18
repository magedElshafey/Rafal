import type { AddCartLineInput, CartSnapshot } from "@/features/cart/types/cart.types";
import type { ProductDto } from "@/features/products/api/product-dto";
import type { ListingQuickAdd } from "@/features/products/types/product-listing.types";

export function deriveListingQuickAdd(
  product: Pick<ProductDto, "is_personalizable" | "variants" | "max_order_quantity">,
): ListingQuickAdd {
  if (product.is_personalizable) return { kind: "customize" };
  if (product.variants.length === 1) {
    return {
      kind: "direct", variantId: String(product.variants[0]!.id),
      ...(product.max_order_quantity != null && { maxCartItemQuantity: product.max_order_quantity }),
    };
  }
  return { kind: "select-options" };
}

export function getDirectQuickAddInput(
  productId: string,
  quickAdd: ListingQuickAdd,
): AddCartLineInput | null {
  return quickAdd.kind === "direct"
    ? { productId, variantId: quickAdd.variantId, quantity: 1 }
    : null;
}

export function getQuickAddActivation(
  quickAdd: ListingQuickAdd,
): "direct" | "pdp" {
  if (quickAdd.kind === "direct") return "direct";
  return "pdp";
}

export function canStartQuickAdd({
  activationLocked,
  cityTransitionLocked,
  disabled,
  pending,
}: {
  activationLocked: boolean;
  cityTransitionLocked: boolean;
  disabled: boolean;
  pending: boolean;
}) {
  return !disabled && !cityTransitionLocked && !pending && !activationLocked;
}

export function getQuickAddTriggerAccessibility(
  blocked: boolean,
  selectorOpen: boolean,
) {
  return {
    ariaDisabled: blocked,
    disabled: blocked && !selectorOpen,
  };
}
export function getProductCardCartLine(cart: CartSnapshot | undefined, productId: string) {
  const matches = cart?.lines.filter((line) => line.product.id === productId) ?? [];
  return matches.length === 1 && matches[0].personalization === null ? matches[0] : null;
}

export function canIncrementProductCardLine(
  cart: CartSnapshot | undefined, productId: string, cityId: number | null,
  projectionReady: boolean, productLimit?: number,
) {
  const line = getProductCardCartLine(cart, productId);
  const variantHeld = cart?.lines.reduce((sum, item) => sum + (item.variant.id === line?.variant.id ? item.quantity : 0), 0) ?? 0;
  const productHeld = cart?.lines.reduce((sum, item) => sum + (item.product.id === productId ? item.quantity : 0), 0) ?? 0;
  const effectiveLimit = productLimit ?? line?.product.maxOrderQuantity ?? cart?.maxCartItemQuantity;
  return !!cart && !!line && projectionReady && cityId !== null &&
    line.availability?.cityId === cityId && line.availability.inStock &&
    variantHeld < line.availability.available &&
    typeof effectiveLimit === "number" && productHeld < effectiveLimit;
}
