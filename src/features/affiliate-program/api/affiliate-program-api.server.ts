import "server-only";

import type { Locale } from "next-intl";
import { parseAffiliateProgramResponse } from "@/features/affiliate-program/api/parse-affiliate-program";
import type { AffiliateProgram } from "@/features/affiliate-program/types/affiliate-program.types";
import { serverApi } from "@/lib/api/server-api";

export async function getAffiliateProgramFromApi(
  locale: Locale,
  accessToken: string | null,
): Promise<AffiliateProgram> {
  const payload = await serverApi.request<unknown>({
    locale,
    path: "/affiliate-program",
    method: "GET",
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  const { data } = parseAffiliateProgramResponse(payload);
  // Explicit public projection; application internals and credentials never escape.
  return {
    accepting: data.accepting,
    showJoinLink: data.show_join_link,
    isAffiliate: data.is_affiliate,
    discountPercent: data.discount_percent,
    termsPage: data.terms_page,
    myApplication: data.my_application,
  };
}
