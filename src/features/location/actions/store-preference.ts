"use server";

import { cookies } from "next/headers";
import { getStoreLocale, mainStoreCode, type Language } from "@/i18n/routing";
import { getStoreCities, getStoreDirectory, storeDirectoryEnabled } from "../api/store-directory";
import { GUEST_CITY_COOKIE_NAME } from "../constants";
import { clearCurrentCart } from "@/features/cart/server/cart-boundary";
import { getCartDto } from "@/features/cart/api/cart-api.server";
import { resolveCartTransportIdentity } from "@/features/cart/server/cart-auth-context";
import { deleteGuestCartToken } from "@/features/cart/server/guest-cart-session";
import { hasLocale } from "next-intl";
import { getStoreRoute, routing } from "@/i18n/routing";

export async function getPickerCities(country: string, language: Language) {
  const locale = getStoreLocale(country, language);
  if (!storeDirectoryEnabled || !locale) throw new Error("Store directory unavailable.");
  const store = (await getStoreDirectory(locale)).find((item) =>
    item.code === country && item.languages.includes(language));
  if (!store) throw new Error("Store directory unavailable.");
  return getStoreCities(locale, store.code);
}

export async function saveStorePreference(country: string, language: Language, cityId: number | null, originLocale: string, confirmedCartClear: boolean): Promise<{ kind: "saved" } | { kind: "confirmation-required"; cartCountry: string } | { kind: "failed" }> {
  const locale = getStoreLocale(country, language);
  if (!locale || !hasLocale(routing.locales, originLocale) || (cityId !== null && !Number.isSafeInteger(cityId))) return { kind: "failed" };
  if (!storeDirectoryEnabled) return { kind: "failed" };
  const stores = await getStoreDirectory(locale);
  if (!stores.some(store => store.code === country && store.languages.includes(language))) return { kind: "failed" };
  const cities = await getStoreCities(locale, country);
  if (cityId === null ? cities.length > 0 : !cities.some(city => city.id === cityId)) return { kind: "failed" };
  const originCountry = getStoreRoute(originLocale).country;
  const identity = await resolveCartTransportIdentity(originCountry);
  const currentCart = await getCartDto(identity, originLocale, undefined, true);
  if (!currentCart.success) return { kind: "failed" };
  const foreign = currentCart.data.country_code !== country;
  if (foreign && currentCart.data.items_count > 0) {
    if (!confirmedCartClear) return { kind: "confirmation-required", cartCountry: currentCart.data.country_code };
    const owner = stores.find(store => store.code === currentCart.data.country_code);
    const cartLocale = getStoreLocale(currentCart.data.country_code, owner && !owner.languages.includes(language) ? owner.defaultLanguage : language);
    if (!cartLocale) return { kind: "failed" };
    const cleared = await clearCurrentCart(cartLocale);
    if (!cleared.ok) return { kind: "failed" };
  } else if (foreign && identity.kind === "guest" && identity.token) {
    const { items, lines_count, totals, token } = currentCart.data;
    if (lines_count !== 0 || items.length !== 0 || totals.items_count !== 0 || totals.lines_count !== 0 ||
        (token && token !== identity.token)) return { kind: "failed" };
    const latest = await resolveCartTransportIdentity(originCountry);
    if (latest.kind !== "guest" || latest.token !== identity.token) return { kind: "failed" };
    await deleteGuestCartToken(originCountry, { token: identity.token, destination: country });
  }
  const jar = await cookies();
  const options = { path: "/", sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", maxAge: 31_536_000 };
  const cityCookie = `${GUEST_CITY_COOKIE_NAME}_${country}`;
  if (cityId === null) jar.delete(cityCookie);
  else jar.set(cityCookie, String(cityId), options);
  if (country === mainStoreCode) jar.delete(GUEST_CITY_COOKIE_NAME);
  jar.set("rafal_store_preference", locale, options);
  return { kind: "saved" };
}
