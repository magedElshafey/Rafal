export type AffiliatePayoutInput = {
  amount: string;
  beneficiary_name: string;
  iban: string;
  save_bank_details: boolean;
};

export type PayoutField = "amount" | "beneficiary_name" | "iban";
export type PayoutErrors = Partial<Record<PayoutField, "invalid" | "minimum" | "available">>;

export function payoutMinorUnits(decimal: string, decimals = 2): bigint {
  const [whole, fraction = ""] = decimal.split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

export function validateAffiliatePayout(value: AffiliatePayoutInput, minimum: string, available: string, decimals = 2): PayoutErrors {
  const errors: PayoutErrors = {};
  const amount = value.amount.trim();
  if (!new RegExp(`^\\d{1,64}(?:\\.\\d{1,${decimals}})?$`).test(amount) || payoutMinorUnits(amount, decimals) <= BigInt(0)) {
    errors.amount = "invalid";
  } else if (payoutMinorUnits(amount, decimals) < payoutMinorUnits(minimum, decimals)) {
    errors.amount = "minimum";
  } else if (payoutMinorUnits(amount, decimals) > payoutMinorUnits(available, decimals)) {
    errors.amount = "available";
  }
  const nameLength = Array.from(value.beneficiary_name.trim()).length;
  if (nameLength < 3 || nameLength > 100) errors.beneficiary_name = "invalid";
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value.iban.trim().replace(/\s+/g, "").toUpperCase())) errors.iban = "invalid";
  return errors;
}

export function normalizePayoutAmount(amount: string, decimals = 2): string {
  const [whole, fraction = ""] = amount.trim().split(".");
  return `${BigInt(whole)}.${fraction.padEnd(decimals, "0")}`;
}
