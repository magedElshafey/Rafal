import "server-only";

import type { Locale } from "next-intl";

import { getAffiliateMeDto } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import {
  mapAffiliateIdentity,
  parseAffiliateNextStep,
} from "@/features/affiliate-panel/api/parse-affiliate-panel-dto";
import { getAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type {
  AffiliateIdentity,
  AffiliateNextStep,
} from "@/features/affiliate-panel/types/affiliate-panel.types";
import { affiliateStepPath } from "@/features/affiliate-panel/utils/affiliate-next-step";
import { redirect } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/api-error";

export type AffiliateSessionRead =
  | { state: "anonymous" }
  | { state: "invalid" }
  | { state: "authenticated"; affiliate: AffiliateIdentity };

export function getAffiliateNextStepFromError(
  error: unknown,
): AffiliateNextStep | undefined {
  if (!(error instanceof ApiError) || error.status !== 403) return undefined;
  if (
    typeof error.details !== "object" ||
    error.details === null ||
    Array.isArray(error.details)
  ) {
    return undefined;
  }
  const value = (error.details as Record<string, unknown>).next_step;
  try {
    return parseAffiliateNextStep(value, "errors.next_step");
  } catch {
    return undefined;
  }
}

export async function readAffiliateSession(
  locale: Locale,
): Promise<AffiliateSessionRead> {
  const token = await getAffiliateAccessToken();
  if (!token) return { state: "anonymous" };

  try {
    const response = await getAffiliateMeDto(locale, token);
    return {
      state: "authenticated",
      affiliate: mapAffiliateIdentity(response.data),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { state: "invalid" };
    }
    throw error;
  }
}

export async function requireAffiliate(
  locale: Locale,
): Promise<AffiliateIdentity> {
  const session = await readAffiliateSession(locale);
  if (session.state === "authenticated") return session.affiliate;

  return redirect({
    href: {
      pathname: "/affiliate/login",
      query: {
        state:
          session.state === "invalid"
            ? "session-expired"
            : "authentication-required",
      },
    },
    locale,
  });
}

export function enforceAffiliateStep(
  locale: Locale,
  nextStep: AffiliateNextStep,
  expected: AffiliateNextStep,
) {
  if (nextStep !== expected) {
    redirect({ href: affiliateStepPath(nextStep), locale });
  }
}
