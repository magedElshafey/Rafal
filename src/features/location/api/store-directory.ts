import "server-only";

import { cache } from "react";
import type { Locale } from "next-intl";
import { getStoreLocale, getStoreRoute, type CountryCode, type Language } from "@/i18n/routing";
import { serverApi } from "@/lib/api/server-api";
import type { City } from "../types";
import { parseCurrencyDto } from "@/lib/api/currency-dto";
import { parseRegionsResponse, mapCityDto } from "./regions";

export type LiveStore = {
  code: CountryCode;
  name: Record<Language, string>;
  currency: string;
  isMain: boolean;
  languages: Language[];
};

export const storeDirectoryEnabled = process.env.RAFAL_MULTI_COUNTRY === "1";

export const getStoreDirectory = cache(async (locale: Locale) => {
  const response = await serverApi.request<{ success: boolean; data: unknown[] }>({
    locale, path: "/countries", cache: "no-store", retry: false,
  });
  if (response.success !== true || !Array.isArray(response.data)) throw new Error("Invalid store directory.");
  const stores: LiveStore[] = [];
  for (const value of response.data) {
    if (!value || typeof value !== "object") continue;
    const row = value as Record<string, unknown>;
    if (typeof row.code !== "string" || typeof row.name !== "string" || !row.name.trim() || !Array.isArray(row.locales)) continue;
    const currency = parseCurrencyDto(row.currency, `countries.${row.code}.currency`);
    const code = row.code;
    const languages = (["ar", "en"] as const).filter((language) =>
      row.locales instanceof Array && row.locales.includes(language) && getStoreLocale(code, language));
    if (!languages.length || stores.some((store) => store.code === code)) continue;
    stores.push({ code: code as CountryCode, name: { ar: row.name, en: row.name },
      currency: currency.code, isMain: row.is_default === true, languages });
  }
  return stores;
});

export const getStoreCities = cache(async (locale: Locale, country: CountryCode): Promise<City[]> => {
  const response = await serverApi.request<unknown>({
    locale, country, path: "/regions", cache: "no-store", retry: false,
  });
  return parseRegionsResponse(response).data.flatMap(region =>
    region.cities.filter(city => city.is_active).map(city => mapCityDto(city, region.name)));
});

export const resolveStoreContext = cache(async (locale: Locale) => {
  const route = getStoreRoute(locale);
  const stores = await getStoreDirectory(locale);
  const store = stores.find(({ code, languages }) => code === route.country && languages.includes(route.language));
  return { ...route, store, stores };
});

export async function unavailableStoreDestination(locale: Locale, stores: LiveStore[]) {
  const { language } = getStoreRoute(locale);
  const main = stores.find((item) => item.isMain && item.languages.includes(language));
  const destination = main && getStoreLocale(main.code, language);
  if (!destination || destination === locale) return null;
  return `${getStoreRoute(destination).prefix}?store-notice=unavailable`;
}
