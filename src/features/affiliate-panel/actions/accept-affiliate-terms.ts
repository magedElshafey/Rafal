"use server";

import {
  acceptAffiliateTermsDto,
  getAffiliateMeDto,
  getAffiliateTermsDto,
} from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import {
  isRecord,
  mapAffiliateActionError,
  parseAffiliateLocale,
} from "@/features/affiliate-panel/actions/affiliate-action-utils";
import { getAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type { AffiliateOnboardingResult } from "@/features/affiliate-panel/types/affiliate-panel.types";
import { ApiError } from "@/lib/api/api-error";

export async function acceptAffiliateTerms(
  input: unknown,
  localeValue: unknown,
): Promise<AffiliateOnboardingResult> {
  const locale = parseAffiliateLocale(localeValue);
  const accepted = isRecord(input) && input.accepted === true;
  if (!locale || !accepted) {
    return { ok: false, error: { code: "terms-required" } };
  }
  const viewedPageId = input.pageId;
  if (typeof viewedPageId !== "number" || !Number.isSafeInteger(viewedPageId) || viewedPageId < 1) {
    return { ok: false, error: { code: "terms-review-required" } };
  }

  const token = await getAffiliateAccessToken();
  if (!token) return { ok: false, error: { code: "unauthorized" } };

  try {
    const me = await getAffiliateMeDto(locale, token);
    if (me.data.next_step !== "accept_terms") {
      return { ok: true, nextStep: me.data.next_step };
    }
    const current = await getAffiliateTermsDto(locale, token).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) throw error;
      return null;
    });
    if (current?.data?.page_id !== viewedPageId || !current.data.content.trim()) {
      return { ok: false, error: { code: "terms-review-required" } };
    }
    const response = await acceptAffiliateTermsDto(locale, token);
    return { ok: true, nextStep: response.data.next_step };
  } catch (error) {
    return mapAffiliateActionError(error);
  }
}
