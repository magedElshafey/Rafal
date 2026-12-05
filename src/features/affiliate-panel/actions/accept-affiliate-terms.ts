"use server";

import {
  acceptAffiliateTermsDto,
  getAffiliateMeDto,
} from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import {
  isRecord,
  mapAffiliateActionError,
  parseAffiliateLocale,
} from "@/features/affiliate-panel/actions/affiliate-action-utils";
import { getAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type { AffiliateOnboardingResult } from "@/features/affiliate-panel/types/affiliate-panel.types";

export async function acceptAffiliateTerms(
  input: unknown,
  localeValue: unknown,
): Promise<AffiliateOnboardingResult> {
  const locale = parseAffiliateLocale(localeValue);
  const accepted = isRecord(input) && input.accepted === true;
  if (!locale || !accepted) {
    return { ok: false, error: { code: "terms-required" } };
  }

  const token = await getAffiliateAccessToken();
  if (!token) return { ok: false, error: { code: "unauthorized" } };

  try {
    const me = await getAffiliateMeDto(locale, token);
    if (me.data.next_step !== "accept_terms") {
      return { ok: true, nextStep: me.data.next_step };
    }
    const response = await acceptAffiliateTermsDto(locale, token);
    return { ok: true, nextStep: response.data.next_step };
  } catch (error) {
    return mapAffiliateActionError(error);
  }
}
