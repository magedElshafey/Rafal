"use server";

import {
  changeAffiliatePasswordDto,
  getAffiliateMeDto,
} from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import {
  isRecord,
  mapAffiliateActionError,
  parseAffiliateLocale,
} from "@/features/affiliate-panel/actions/affiliate-action-utils";
import { getAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type { AffiliateOnboardingResult } from "@/features/affiliate-panel/types/affiliate-panel.types";
import { validateAffiliatePassword } from "@/features/affiliate-panel/utils/validate-affiliate-password";

export async function changeAffiliatePassword(
  input: unknown,
  localeValue: unknown,
): Promise<AffiliateOnboardingResult> {
  const locale = parseAffiliateLocale(localeValue);
  const password = isRecord(input) && typeof input.password === "string"
    ? input.password
    : "";
  const passwordConfirmation =
    isRecord(input) && typeof input.passwordConfirmation === "string"
      ? input.passwordConfirmation
      : "";
  const validation = validateAffiliatePassword(password, passwordConfirmation);

  if (!locale || !validation.ok) {
    return {
      ok: false,
      error: {
        code: "invalid-input",
        fields: validation.ok ? ["password"] : validation.fields,
      },
    };
  }

  const token = await getAffiliateAccessToken();
  if (!token) return { ok: false, error: { code: "unauthorized" } };

  try {
    const me = await getAffiliateMeDto(locale, token);
    if (me.data.next_step !== "change_password" || !me.data.must_change_password) {
      return { ok: true, nextStep: me.data.next_step };
    }
    const response = await changeAffiliatePasswordDto(locale, token, {
      password,
      password_confirmation: passwordConfirmation,
    });
    return { ok: true, nextStep: response.data.next_step };
  } catch (error) {
    return mapAffiliateActionError(error);
  }
}
