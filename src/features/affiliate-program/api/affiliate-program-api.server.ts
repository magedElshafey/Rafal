import "server-only";

import type { Locale } from "next-intl";
import { parseAffiliateProgramResponse } from "@/features/affiliate-program/api/parse-affiliate-program";
import type { AffiliateProgram } from "@/features/affiliate-program/types/affiliate-program.types";
import { serverApi } from "@/lib/api/server-api";
import type { AffiliateProgramResponseDto } from "./affiliate-program-dto";
import type { AffiliateApplicationInput } from "../types/affiliate-application.types";

export function mapAffiliateProgram(data: AffiliateProgramResponseDto["data"]): AffiliateProgram {
  return {
    accepting: data.accepting, showJoinLink: data.show_join_link, isAffiliate: data.is_affiliate,
    discountPercent: data.discount_percent, termsPage: data.terms_page,
    myApplication: data.my_application ? {
      id: data.my_application.id, status: data.my_application.status,
      rejectionReason: data.my_application.rejection_reason, createdAt: data.my_application.created_at,
    } : null,
  };
}

export async function submitAffiliateApplication(locale: Locale, accessToken: string, input: AffiliateApplicationInput) {
  const payload = await serverApi.request<unknown>({
    locale, path: "/affiliate-program/applications", method: "POST", retry: false,
    headers: { Authorization: `Bearer ${accessToken}` }, body: input,
  });
  const response = parseAffiliateProgramResponse(payload);
  if (response.data.my_application?.status !== "pending") {
    throw new Error("Application creation was not confirmed.");
  }
  return { programme: mapAffiliateProgram(response.data), message: response.message };
}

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
  return mapAffiliateProgram(data);
}
