import "server-only";

import type { Locale } from "next-intl";

import {
  affiliatePanelEndpoints,
  type AffiliateLoginDto,
  type AffiliatePasswordDto,
} from "@/features/affiliate-panel/api/affiliate-panel-dto";
import {
  parseAffiliateLoginResponse,
  parseAffiliateMeResponse,
  parseAffiliateNextStepResponse,
  parseAffiliateTermsResponse,
} from "@/features/affiliate-panel/api/parse-affiliate-panel-dto";
import { serverApi } from "@/lib/api/server-api";

function affiliateHeaders(accessToken?: string): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export async function loginAffiliateDto(locale: Locale, body: AffiliateLoginDto) {
  const payload = await serverApi.request<unknown, AffiliateLoginDto>({
    locale,
    path: affiliatePanelEndpoints.login,
    method: "POST",
    body,
    retry: false,
  });
  return parseAffiliateLoginResponse(payload);
}

export async function getAffiliateMeDto(locale: Locale, accessToken: string) {
  const payload = await serverApi.request<unknown>({
    locale,
    path: affiliatePanelEndpoints.me,
    headers: affiliateHeaders(accessToken),
    cache: "no-store",
    retry: false,
  });
  return parseAffiliateMeResponse(payload);
}

export async function changeAffiliatePasswordDto(
  locale: Locale,
  accessToken: string,
  body: AffiliatePasswordDto,
) {
  const payload = await serverApi.request<unknown, AffiliatePasswordDto>({
    locale,
    path: affiliatePanelEndpoints.password,
    method: "POST",
    headers: affiliateHeaders(accessToken),
    body,
    retry: false,
  });
  return parseAffiliateNextStepResponse(payload);
}

export async function getAffiliateTermsDto(
  locale: Locale,
  accessToken: string,
) {
  const payload = await serverApi.request<unknown>({
    locale,
    path: affiliatePanelEndpoints.terms,
    headers: affiliateHeaders(accessToken),
    cache: "no-store",
    retry: false,
  });
  return parseAffiliateTermsResponse(payload);
}

export async function acceptAffiliateTermsDto(
  locale: Locale,
  accessToken: string,
) {
  const payload = await serverApi.request<unknown>({
    locale,
    path: affiliatePanelEndpoints.terms,
    method: "POST",
    headers: affiliateHeaders(accessToken),
    retry: false,
  });
  return parseAffiliateNextStepResponse(payload);
}

export async function logoutAffiliateDto(
  locale: Locale,
  accessToken: string,
) {
  await serverApi.request<unknown>({
    locale,
    path: affiliatePanelEndpoints.logout,
    method: "POST",
    headers: affiliateHeaders(accessToken),
    retry: false,
  });
}
