import type { Metadata } from "next";
import type { Locale } from "next-intl";

import { baseLanguages, getStoreLocale, getStoreRoute, type StoreLocale } from "@/i18n/routing";
import { resolveStoreContext, storeDirectoryEnabled } from "@/features/location/api/store-directory";

export async function getLocalizedAlternates(
  locale: Locale,
  pathname: string,
  availableLocales?: readonly StoreLocale[],
): Promise<Metadata["alternates"]> {
  const current = getStoreRoute(locale);
  const variants = availableLocales ?? (storeDirectoryEnabled
    ? (await resolveStoreContext(locale)).store?.languages ?? []
    : baseLanguages).flatMap(language => getStoreLocale(current.country, language) ?? []);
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
