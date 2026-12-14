export type CheckoutPaymentCode = string;

// Card remains the initial selection only when it is actually advertised.
export const legacyCheckoutPaymentMethod = "card" as const;

export function isCheckoutPaymentCode(code: string): boolean {
  return /^[a-z][a-z0-9_]{0,63}$/.test(code) && code !== "bank_transfer";
}

export function canSelectCheckoutPayment(code: string, advertised = false, available = true): boolean {
  return advertised && available && isCheckoutPaymentCode(code);
}

export function canSubmitCheckoutPayment(selectedCode: string | null, advertised = false, available = true): boolean {
  return selectedCode !== null && canSelectCheckoutPayment(selectedCode, advertised, available);
}
