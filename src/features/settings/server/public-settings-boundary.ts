import "server-only";
import type { Locale } from "next-intl";

import { cache } from "react";

import { getPublicSettingsFromApi } from "@/features/settings/api/public-settings-api.server";
import type { PublicSettings } from "@/features/settings/types/public-settings.types";
import type { CountryCode } from "@/i18n/routing";

export const getPublicSettings = cache(
  async (locale: Locale, country?: CountryCode): Promise<PublicSettings> => getPublicSettingsFromApi(locale, country),
);
