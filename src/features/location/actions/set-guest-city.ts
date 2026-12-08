"use server";

import { cookies, headers } from "next/headers";

import { GUEST_CITY_COOKIE_NAME } from "@/features/location/constants";
import { mainStoreCode, storeRoutes } from "@/i18n/routing";

export async function setGuestCityId(cityId: number) {
  const path = (await headers()).get("x-rafal-request-path");
  if (path && Object.values(storeRoutes).some(({ prefix, country }) =>
    country !== mainStoreCode && (path === prefix || path.startsWith(`${prefix}/`)))) {
    throw new Error("Use the country-scoped location action.");
  }
  if (!Number.isSafeInteger(cityId) || cityId <= 0) {
    throw new TypeError("Invalid city ID");
  }

  const cookieStore = await cookies();

  cookieStore.set(`${GUEST_CITY_COOKIE_NAME}_${mainStoreCode}`, String(cityId), {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  cookieStore.delete(GUEST_CITY_COOKIE_NAME);
}
