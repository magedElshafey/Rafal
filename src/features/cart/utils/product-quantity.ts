import type { CartSnapshot } from "@/features/cart/types/cart.types";

export function heldProductQuantity(cart: CartSnapshot, productId: string, exceptLineId?: string): number {
  return cart.lines.reduce((sum, line) =>
    line.product.id === productId && (exceptLineId === undefined || line.id !== exceptLineId) ? sum + line.quantity : sum, 0);
}

export function heldVariantQuantity(cart: CartSnapshot, variantId: string, exceptLineId?: string): number {
  return cart.lines.reduce((sum, line) =>
    line.variant.id === variantId && (exceptLineId === undefined || line.id !== exceptLineId) ? sum + line.quantity : sum, 0);
}

export function remainingProductCapacity(cart: CartSnapshot, productId: string, limit: number, exceptLineId?: string): number {
  return Math.max(0, limit - heldProductQuantity(cart, productId, exceptLineId));
}
