import type { Locale } from "next-intl";

import { formatCurrencyAmount, type CurrencyDto } from "@/lib/api/currency-dto";

const STORE_TIME_ZONE = "Asia/Riyadh";

export function formatOrderMoney(
  locale: Locale,
  amount: number | string,
  currency: string | CurrencyDto,
): string {
  if (typeof currency !== "string") return formatCurrencyAmount(locale, amount, currency);
  return new Intl.NumberFormat(locale, { style: "currency", currency, useGrouping: false })
    .format(amount as number | `${number}`);
}

export function formatOrderDate(locale: Locale, value: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: STORE_TIME_ZONE,
  }).format(new Date(value));
}

export function formatOrderDateTime(locale: Locale, value: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    timeZone: STORE_TIME_ZONE,
  }).format(new Date(value));
}
