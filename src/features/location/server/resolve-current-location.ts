import "server-only";

import type { Locale } from "next-intl";
import { cache } from "react";

import { getCities } from "@/features/location/api/location-api.server";
import { readGuestCityId } from "@/features/location/server/guest-city-session";
import type { City } from "@/features/location/types";
import { getStoreRoute } from "@/i18n/routing";
import { getStoreCities, storeDirectoryEnabled } from "../api/store-directory";

const getCityCatalog = cache(getCities);

export const resolveCurrentLocation = cache(
  async (locale: Locale): Promise<City | null> => {
    const { country } = getStoreRoute(locale);
    const numericCityId = await readGuestCityId(country);

    if (numericCityId === null) {
      return null;
    }

    return (
      (await (storeDirectoryEnabled ? getStoreCities(locale, country) : getCityCatalog(locale))).find(
        (city) => city.id === numericCityId,
      ) ?? null
    );
  },
);
