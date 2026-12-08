import type { Metadata } from "next";
import type { Locale } from "next-intl";

import { getStoreRoute, mainStoreCode, routing, type StoreLocale } from "@/i18n/routing";

export function getLocalizedAlternates(
  locale: Locale,
  pathname: string,
  availableLocales?: readonly StoreLocale[],
): Metadata["alternates"] {
  const current = getStoreRoute(locale);
  const variants = availableLocales ?? routing.locales.filter((candidate) =>
    getStoreRoute(candidate).country === current.country && current.country === mainStoreCode);
  return {
    canonical: `${current.prefix}${pathname === "/" ? "" : pathname}`,

    languages: Object.fromEntries(
      variants.map((supportedLocale) => [
        supportedLocale,
        `${getStoreRoute(supportedLocale).prefix}${pathname === "/" ? "" : pathname}`,
      ]),
    ),
  };
}
