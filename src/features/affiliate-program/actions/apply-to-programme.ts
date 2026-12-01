"use server";

import { hasLocale } from "next-intl";
import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { getAffiliateProgramFromApi, submitAffiliateApplication } from "../api/affiliate-program-api.server";
import { getAffiliateTerms } from "../server/affiliate-terms";
import { validateAffiliateApplication } from "../utils/validate-affiliate-application";
import { applicationFieldErrors, safeApplicationMessage } from "../utils/application-feedback";
import type { ApplicationResult } from "../types/affiliate-application.types";
import { ApiError } from "@/lib/api/api-error";

export async function applyToProgramme(value: unknown, localeValue: unknown, viewedTerms: unknown): Promise<ApplicationResult> {
  if (typeof localeValue !== "string" || !hasLocale(routing.locales, localeValue)) return { kind: "unavailable" };
  const locale = localeValue;
  const validation = validateAffiliateApplication(value);
  if (!validation.ok) return { kind: "validation" };
  let token: string | null = null;
  let postStarted = false;
  try {
    token = await getAccessToken();
    if (!token) return { kind: "unauthorized" };
    const user = await getCurrentUser(locale);
    if (!user) return { kind: "unauthorized" };
    if (!user.profileComplete) return { kind: "unavailable" };
    const programme = await getAffiliateProgramFromApi(locale, token);
    if (!programme.accepting) return { kind: "closed", programme };
    if (programme.isAffiliate || (programme.myApplication && programme.myApplication.status !== "rejected")) return { kind: "conflict", programme };
    if (!programme.showJoinLink) return { kind: "unavailable", programme };
    if (!viewedTerms || typeof viewedTerms !== "object" || !("id" in viewedTerms) || !("slug" in viewedTerms) ||
      viewedTerms.id !== programme.termsPage?.id || viewedTerms.slug !== programme.termsPage?.slug) return { kind: "termsUnavailable" };
    if (!await getAffiliateTerms(programme, locale)) return { kind: "termsUnavailable" };
    postStarted = true;
    const result = await submitAffiliateApplication(locale, token, validation.input);
    // The backend changed application state without a cookie mutation. Evict the
    // Join route's RSC snapshot so revisits/back navigation cannot restore its form.
    revalidatePath(`/${locale}/affiliate-program`);
    return { kind: "success", programme: result.programme, message: safeApplicationMessage(result.message) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { kind: "unauthorized" };
    if (error instanceof ApiError && error.status === 422) return { kind: "validation", fieldErrors: applicationFieldErrors(error.details) };
    if (error instanceof ApiError && error.status === 429) return { kind: "rateLimited" };
    const kind = error instanceof ApiError && error.status === 403 ? "closed"
      : error instanceof ApiError && error.status === 409 ? "conflict" : "uncertain";
    if (!postStarted || !token) return { kind: kind === "uncertain" ? "unavailable" : kind };
    // Never replay POST. Even malformed success or a lost response may have created it.
    try {
      const programme = await getAffiliateProgramFromApi(locale, token);
      revalidatePath(`/${locale}/affiliate-program`);
      return { kind: kind === "uncertain" ? "reconciled" : kind, programme };
    } catch { return { kind: "uncertain" }; }
  }
}
