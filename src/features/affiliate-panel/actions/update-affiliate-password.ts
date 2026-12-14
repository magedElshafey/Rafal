"use server";

import { changeAffiliatePasswordDto, getAffiliateMeDto } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import { isRecord, mapAffiliateActionError, parseAffiliateLocale } from "@/features/affiliate-panel/actions/affiliate-action-utils";
import { getAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type { AffiliateOnboardingResult } from "@/features/affiliate-panel/types/affiliate-panel.types";
import { validateAffiliatePassword } from "@/features/affiliate-panel/utils/validate-affiliate-password";

export async function updateAffiliatePassword(input: unknown, localeValue: unknown): Promise<AffiliateOnboardingResult> {
  const locale = parseAffiliateLocale(localeValue);
  const currentPassword = isRecord(input) && typeof input.currentPassword === "string" ? input.currentPassword : "";
  const password = isRecord(input) && typeof input.password === "string" ? input.password : "";
  const confirmation = isRecord(input) && typeof input.passwordConfirmation === "string" ? input.passwordConfirmation : "";
  const validation = validateAffiliatePassword(password, confirmation);
  if (!locale || !currentPassword || !validation.ok) {
    return { ok: false, error: { code: "invalid-input", fields: [
      ...(!currentPassword ? ["currentPassword" as const] : []),
      ...(!validation.ok ? validation.fields : []),
    ] } };
  }

  const token = await getAffiliateAccessToken();
  if (!token) return { ok: false, error: { code: "unauthorized" } };

  try {
    const me = await getAffiliateMeDto(locale, token);
    if (me.data.next_step !== null) return { ok: true, nextStep: me.data.next_step };
    if (me.data.must_change_password) return { ok: false, error: { code: "service-unavailable" } };
    const response = await changeAffiliatePasswordDto(locale, token, {
      current_password: currentPassword,
      password,
      password_confirmation: confirmation,
    });
    return { ok: true, nextStep: response.data.next_step };
  } catch (error) {
    const failure = await mapAffiliateActionError(error);
    return { ok: false, error: { code: failure.error.code } };
  }
}
