import { defineRouting } from "next-intl/routing";

export const baseLanguages = ["ar", "en"] as const;
export type Language = (typeof baseLanguages)[number];

export const storeRoutes = {
  "ar-SA": { country: "SA", language: "ar", prefix: "/sa-ar" },
  "en-SA": { country: "SA", language: "en", prefix: "/sa-en" },
  "ar-AE": { country: "AE", language: "ar", prefix: "/ae-ar" },
  "en-AE": { country: "AE", language: "en", prefix: "/ae-en" },
} as const;

export type StoreLocale = keyof typeof storeRoutes;
export type CountryCode = (typeof storeRoutes)[StoreLocale]["country"];
export const mainStoreCode: CountryCode = "SA";
const locales = Object.keys(storeRoutes) as StoreLocale[];

export function getStoreLocale(country: string, language: Language) {
  return locales.find((locale) => storeRoutes[locale].country === country &&
    storeRoutes[locale].language === language);
}

export function getStoreRoute(locale: StoreLocale | Language) {
  return storeRoutes[locale === "ar" ? "ar-SA" : locale === "en" ? "en-SA" : locale];
}

export const routing = defineRouting({
  locales,
  defaultLocale: "ar-SA",
  localePrefix: {
    mode: "always",
    prefixes: Object.fromEntries(locales.map((locale) => [locale, storeRoutes[locale].prefix])),
  },
  localeDetection: false,
  alternateLinks: false,
});
