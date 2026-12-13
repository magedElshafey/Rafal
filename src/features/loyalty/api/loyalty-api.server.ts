import "server-only";

import type { Locale } from "next-intl";

import { requireUser } from "@/features/auth/server/auth-boundary";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { parseLoyaltySummary } from "@/features/loyalty/api/parse-loyalty-summary";
import { serverApi } from "@/lib/api/server-api";
import { getStoreRoute } from "@/i18n/routing";

export async function getLoyaltySummary(locale: Locale) {
  await requireUser("/account/loyalty", locale);
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error("An authenticated session is required for Loyalty.");

  const payload = await serverApi.request<unknown>({
    locale,
    path: "/loyalty",
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const summary = parseLoyaltySummary(payload);
  if (summary.countryCode !== getStoreRoute(locale).country) throw new Error("Loyalty wallet country mismatch.");
  return summary;
}
