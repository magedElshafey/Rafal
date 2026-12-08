export const legacyCatalogueCurrency = "SAR";
const supportedCurrencies = new Set(["SAR", "AED", "QAR", "KWD", "BHD", "OMR"]);

export function isCatalogueCurrency(value: unknown): value is string {
  return typeof value === "string" && supportedCurrencies.has(value);
}

export function catalogueMoneyFormatter(locale: string, currency = legacyCatalogueCurrency) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    ...(locale.startsWith("ar")
      ? { numberingSystem: "arab" }
      : { currencyDisplay: "code" }),
  });
}
