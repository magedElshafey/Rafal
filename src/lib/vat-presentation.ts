// Display only: the current Cart/Quote contract supplies VAT-exclusive components.
// Keep the decimal product exact; the existing currency formatter owns rounding.
// Never use this for total, amount_due, VAT itself, or payment requests.
export function vatInclusiveAmount(amount: string, rate: string): string {
  const decimal = (value: string) => {
    if (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value)) return null;
    const [whole, fraction = ""] = value.split(".");
    return { units: BigInt(whole + fraction), places: fraction.length };
  };
  const price = decimal(amount);
  const percent = decimal(rate);
  if (!price || !percent) return amount;
  const rateScale = BigInt(10) ** BigInt(percent.places + 2);
  const units = price.units * (rateScale + percent.units);
  const places = price.places + percent.places + 2;
  const digits = units.toString().padStart(places + 1, "0");
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return digits.slice(0, -places) + (fraction ? `.${fraction}` : "");
}

// Reconcile independently formatted rows without allocating tax to any row.
// This is a display difference, not a backend fee or a change to the total.
export function vatDisplayRounding(total: string, rate: string, currency: string,
  charges: readonly string[], discounts: readonly string[]): string | null {
  let decimals: number;
  try {
    const configured = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
    if (configured === undefined) return null;
    decimals = configured;
  }
  catch { return null; }
  const scale = BigInt(10) ** BigInt(decimals);
  const minor = (amount: string): bigint | null => {
    if (!/^-?\d+(?:\.\d+)?$/.test(amount)) return null;
    const negative = amount.startsWith("-");
    const [whole, fraction = ""] = (negative ? amount.slice(1) : amount).split(".");
    const units = BigInt(whole) * scale + BigInt((fraction + "0".repeat(decimals)).slice(0, decimals) || "0") +
      (fraction.length > decimals && fraction[decimals] >= "5" ? BigInt(1) : BigInt(0));
    return negative ? -units : units;
  };
  const totalMinor = minor(total);
  const chargeMinors = charges.map(amount => minor(vatInclusiveAmount(amount, rate)));
  const discountMinors = discounts.map(amount => minor(vatInclusiveAmount(amount, rate)));
  if (totalMinor === null || chargeMinors.includes(null) || discountMinors.includes(null)) return null;
  const sum = (values: readonly (bigint | null)[]) => values.reduce<bigint>(
    (value, amount) => value + (amount as bigint), BigInt(0));
  const difference = totalMinor - sum(chargeMinors) + sum(discountMinors);
  const magnitude = difference < BigInt(0) ? -difference : difference;
  // Never disguise a substantive contract inconsistency as rounding.
  const rows = [...charges, ...discounts].filter(value => Number(value) !== 0).length;
  if (magnitude === BigInt(0) || magnitude > BigInt(Math.ceil((rows + 1) / 2))) return null;
  return `${difference < BigInt(0) ? "-" : ""}${magnitude / scale}${decimals ? `.${(magnitude % scale).toString().padStart(decimals, "0")}` : ""}`;
}
