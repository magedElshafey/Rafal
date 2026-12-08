import type { CheckoutBuyer } from "@/features/checkout/types/checkout.types";
import { normalizeStoreMobile } from "@/lib/phone/store-mobile";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type CheckoutGuestBuyerDraft = {
  name: string;
  email: string;
  phone: string;
};

export function isValidCheckoutEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export function checkoutGuestBuyerFromDraft(
  draft: CheckoutGuestBuyerDraft,
): Extract<CheckoutBuyer, { kind: "guest" }> | null {
  const name = draft.name.trim();
  const email = draft.email.trim();
  const phone = normalizeStoreMobile(draft.phone);

  return name && isValidCheckoutEmail(email) && phone
    ? { kind: "guest", name, email, phone }
    : null;
}
