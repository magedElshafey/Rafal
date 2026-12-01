import "server-only";

import { cache } from "react";
import type { Locale } from "next-intl";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { getAffiliateProgramFromApi } from "@/features/affiliate-program/api/affiliate-program-api.server";
import { interpretAffiliateProgram } from "@/features/affiliate-program/utils/interpret-affiliate-program";

// React request-local memoization only. Reading the session cookie makes this a
// request-time read; do not wrap it in a persistent cache or public settings.
export const getAffiliateProgram = cache(async (locale: Locale) => {
  const accessToken = await getAccessToken();
  // A rejected/expired token must remain an error, not an apparently eligible
  // anonymous response. No auth mutation, redirect or guest retry belongs here.
  const programme = await getAffiliateProgramFromApi(locale, accessToken);
  return {
    programme,
    state: interpretAffiliateProgram(programme, accessToken ? "customer" : "guest"),
  };
});
