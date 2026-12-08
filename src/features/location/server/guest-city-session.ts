import "server-only";

import { cookies } from "next/headers";

import { GUEST_CITY_COOKIE_NAME } from "@/features/location/constants";
import { mainStoreCode, type CountryCode } from "@/i18n/routing";

export async function readGuestCityId(country: CountryCode = mainStoreCode): Promise<number | null> {
  const jar = await cookies();
  const cityId = jar.get(`${GUEST_CITY_COOKIE_NAME}_${country}`)?.value ??
    (country === mainStoreCode ? jar.get(GUEST_CITY_COOKIE_NAME)?.value : undefined);
  if (!cityId || !/^[1-9]\d*$/.test(cityId)) return null;

  const numericCityId = Number(cityId);
  return Number.isSafeInteger(numericCityId) ? numericCityId : null;
}
