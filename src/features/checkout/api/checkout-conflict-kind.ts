// Only these observed upstream messages identify a rejected, non-created order.
export function checkoutConflictKind(status: number, message: string): "order-total-updated" | "self-referral" | null {
  if (status !== 409) return null;
  if (message === "Order total was updated, please review.") return "order-total-updated";
  if (message === "You cannot use your own code.") return "self-referral";
  return null;
}
