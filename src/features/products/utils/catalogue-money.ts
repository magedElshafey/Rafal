import { formatCurrencyAmount, type CurrencyDto } from "@/lib/api/currency-dto";

export const legacyCatalogueCurrency = "SAR";

export function isCatalogueCurrency(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value);
}

export function catalogueMoneyFormatter(locale: string, currency = legacyCatalogueCurrency, details?: CurrencyDto) {
  if (details) return { format: (amount: string | number) => formatCurrencyAmount(locale, amount, details) };
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    useGrouping: false,
    ...(locale.startsWith("ar")
      ? { numberingSystem: "arab" }
      : { currencyDisplay: "code" }),
  });
  return { format: (amount: string | number) => formatter.format(amount as number | `${number}`),
    formatToParts: formatter.formatToParts.bind(formatter) };
}
