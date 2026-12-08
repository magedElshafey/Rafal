"use server";

import { cookies } from "next/headers";
import { getStoreLocale, mainStoreCode, type Language } from "@/i18n/routing";
import { getStoreCities, getStoreDirectory, storeDirectoryEnabled } from "../api/store-directory";
import { GUEST_CITY_COOKIE_NAME } from "../constants";
import { migrateLegacyGuestCart } from "@/features/cart/server/guest-cart-session";

export async function getPickerCities(country: string, language: Language) {
  const locale = getStoreLocale(country, language);
  if (!storeDirectoryEnabled || !locale) return [];
  const store = (await getStoreDirectory(locale)).find((item) =>
    item.code === country && item.languages.includes(language));
  return store ? getStoreCities(locale, store.code) : [];
}

export async function saveStorePreference(country: string, language: Language, cityId: number) {
  const locale = getStoreLocale(country, language);
  if (!locale || !Number.isSafeInteger(cityId)) return false;
  const city = (await getPickerCities(country, language)).find((item) => item.id === cityId);
  if (!city) return false;
  const jar = await cookies();
  const options = { path: "/", sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", maxAge: 31_536_000 };
  jar.set(`${GUEST_CITY_COOKIE_NAME}_${country}`, String(city.id), options);
  if (country === mainStoreCode) jar.delete(GUEST_CITY_COOKIE_NAME);
  await migrateLegacyGuestCart();
  jar.set("rafal_store_preference", locale, options);
  return true;
}
