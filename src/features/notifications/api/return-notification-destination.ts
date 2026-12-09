import type { Locale } from "next-intl";
import { getStoreLocale, getStoreRoute } from "@/i18n/routing";
import { returnDestination } from "@/features/order-returns/utils/return-tracking";

// Consumes the accepted destination object; populated notification envelopes remain backend-owned.
export function resolveReturnNotificationDestination(value: unknown, locale: Locale, guest = false) {
  const destination = returnDestination(value, guest);
  if (!destination) return null;
  const targetLocale = getStoreLocale(destination.country, getStoreRoute(locale).language);
  return targetLocale ? { href: destination.href, locale: targetLocale } : null;
}
