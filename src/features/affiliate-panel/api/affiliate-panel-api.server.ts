import "server-only";

import type { Locale } from "next-intl";

import {
  affiliatePanelEndpoints,
  type AffiliateLoginDto,
  type AffiliatePasswordDto,
  type AffiliateCurrentPasswordDto,
} from "@/features/affiliate-panel/api/affiliate-panel-dto";
import {
  parseAffiliateLoginResponse,
  confirmAffiliateLogout,
  parseAffiliateMeResponse,
  parseAffiliateNextStepResponse,
  parseAffiliateTermsResponse,
} from "@/features/affiliate-panel/api/parse-affiliate-panel-dto";
import { serverApi } from "@/lib/api/server-api";
import { parseAffiliateCode, parseAffiliateDashboard, parseAffiliateOrders } from "./parse-affiliate-panel-data";
import type { DashboardFilter, OrdersFilter } from "../utils/affiliate-panel-filters";
import type { AffiliatePayoutInput } from "../utils/affiliate-payout-validation";
import { confirmCreatedAffiliatePayout, parseAffiliatePayouts } from "./parse-affiliate-payouts";
import { getStoreRoute } from "@/i18n/routing";

function affiliateHeaders(accessToken?: string): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export async function getAffiliatePayouts(locale: Locale, token: string) {
  const data = parseAffiliatePayouts(await serverApi.request<unknown>({
    locale, path: "/affiliate/payouts", headers: affiliateHeaders(token), cache: "no-store",
  }));
  if (data.countryCode !== getStoreRoute(locale).country) throw new Error("Affiliate wallet country mismatch.");
  return data;
}

export async function createAffiliatePayout(locale: Locale, token: string, body: AffiliatePayoutInput) {
  let status: number | undefined;
  const payload = await serverApi.request<unknown, AffiliatePayoutInput>({
    locale, path: "/affiliate/payouts", headers: affiliateHeaders(token),
    method: "POST", body, cache: "no-store", retry: false,
    onResponseStatus: (value) => { status = value; },
  });
  confirmCreatedAffiliatePayout(payload, status);
}

export async function getAffiliateDashboard(locale: Locale, token: string, query: DashboardFilter) {
  const data = parseAffiliateDashboard(await serverApi.request<unknown>({
    locale, path: "/affiliate/dashboard", headers: affiliateHeaders(token), query, cache: "no-store",
  }));
  if (data.countryCode !== getStoreRoute(locale).country) throw new Error("Affiliate dashboard country mismatch.");
  return data;
}

export async function getAffiliateCode(locale: Locale, token: string) {
  return parseAffiliateCode(await serverApi.request<unknown>({
    locale, path: "/affiliate/code", headers: affiliateHeaders(token), cache: "no-store",
  }));
}

export async function getAffiliateOrders(locale: Locale, token: string, query: OrdersFilter) {
  return parseAffiliateOrders(await serverApi.request<unknown>({
    locale, path: "/affiliate/orders", headers: affiliateHeaders(token), query, cache: "no-store",
  }));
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
  body: AffiliatePasswordDto | AffiliateCurrentPasswordDto,
) {
  const payload = await serverApi.request<unknown, AffiliatePasswordDto | AffiliateCurrentPasswordDto>({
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
  const payload = await serverApi.request<unknown>({
    locale,
    path: affiliatePanelEndpoints.logout,
    method: "POST",
    headers: affiliateHeaders(accessToken),
    retry: false,
  });
  confirmAffiliateLogout(payload);
}
