export type AffiliatePayoutInput = {
  amount: string;
  beneficiary_name: string;
  iban: string;
  save_bank_details: boolean;
};

export type PayoutField = "amount" | "beneficiary_name" | "iban";
export type PayoutErrors = Partial<Record<PayoutField, "invalid" | "minimum" | "available">>;

export function payoutMinorUnits(decimal: string): bigint {
  const [whole, fraction = ""] = decimal.split(".");
  return BigInt(whole + fraction.padEnd(2, "0"));
}

export function validateAffiliatePayout(value: AffiliatePayoutInput, minimum: string, available: string): PayoutErrors {
  const errors: PayoutErrors = {};
  const amount = value.amount.trim();
  if (!/^\d{1,64}(?:\.\d{1,2})?$/.test(amount) || payoutMinorUnits(amount) <= BigInt(0)) {
    errors.amount = "invalid";
  } else if (payoutMinorUnits(amount) < payoutMinorUnits(minimum)) {
    errors.amount = "minimum";
  } else if (payoutMinorUnits(amount) > payoutMinorUnits(available)) {
    errors.amount = "available";
  }
  const nameLength = Array.from(value.beneficiary_name.trim()).length;
  if (nameLength < 3 || nameLength > 100) errors.beneficiary_name = "invalid";
  if (!/^SA\d{22}$/.test(value.iban.trim())) errors.iban = "invalid";
  return errors;
}

export function normalizePayoutAmount(amount: string): string {
  const [whole, fraction = ""] = amount.trim().split(".");
  return `${BigInt(whole)}.${fraction.padEnd(2, "0")}`;
}
