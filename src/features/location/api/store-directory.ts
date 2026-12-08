import "server-only";

import { cache } from "react";
import type { Locale } from "next-intl";
import { getStoreLocale, getStoreRoute, type CountryCode, type Language } from "@/i18n/routing";
import { serverApi } from "@/lib/api/server-api";
import { ApiError } from "@/lib/api/api-error";
import type { City } from "../types";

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
    const names = row.name as Partial<Record<Language, unknown>> | undefined;
    if (row.status !== "live" || typeof row.code !== "string" ||
      typeof row.currency !== "string" || !/^[A-Z]{3}$/.test(row.currency) ||
      typeof names?.ar !== "string" || !names.ar.trim() || !Array.isArray(row.languages)) continue;
    const code = row.code;
    const languages = (["ar", "en"] as const).filter((language) =>
      row.languages instanceof Array && row.languages.includes(language) && getStoreLocale(code, language));
    if (!languages.length || stores.some((store) => store.code === code)) continue;
    stores.push({ code: code as CountryCode, name: { ar: names.ar, en: typeof names.en === "string" && names.en.trim() ? names.en : names.ar },
      currency: row.currency, isMain: row.is_main === true, languages });
  }
  return stores;
});

export const getStoreCities = cache(async (locale: Locale, country: CountryCode): Promise<City[]> => {
  const response = await serverApi.request<{ success: boolean; data: unknown[] }>({
    locale, country, path: `/countries/${country}/cities`, cache: "no-store", retry: false,
  });
  if (response.success !== true || !Array.isArray(response.data)) throw new Error("Invalid store cities.");
  return response.data.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const row = value as Record<string, unknown>;
    return row.country_code === country && row.is_active === true && row.is_covered === true &&
      typeof row.id === "number" && Number.isSafeInteger(row.id) && row.id > 0 &&
      typeof row.region_id === "number" && Number.isSafeInteger(row.region_id) && row.region_id > 0 &&
      typeof row.name === "string" && row.name.trim()
      ? [{ id: row.id, regionId: row.region_id, name: row.name, ...(typeof row.region_name === "string" && row.region_name.trim() ? { regionName: row.region_name } : {}) }] : [];
  });
});

export const resolveStoreContext = cache(async (locale: Locale) => {
  const route = getStoreRoute(locale);
  const stores = await getStoreDirectory(locale);
  const store = stores.find(({ code, languages }) => code === route.country && languages.includes(route.language));
  return { ...route, store, stores };
});

export async function unavailableStoreDestination(locale: Locale, stores: LiveStore[]) {
  const { country, language } = getStoreRoute(locale);
  const main = stores.find((item) => item.isMain && item.languages.includes(language));
  const destination = main && getStoreLocale(main.code, language);
  if (!destination || destination === locale) return null;
  let notice = "unavailable";
  try {
    await getStoreCities(locale, country);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.code === "store-paused") notice = "paused";
  }
  return `${getStoreRoute(destination).prefix}?store-notice=${notice}`;
}
