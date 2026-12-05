"use server";

import { loginAffiliateDto } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import {
  isRecord,
  parseAffiliateLocale,
} from "@/features/affiliate-panel/actions/affiliate-action-utils";
import { setAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type { AffiliateOnboardingResult } from "@/features/affiliate-panel/types/affiliate-panel.types";
import { ApiError } from "@/lib/api/api-error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function loginAffiliate(
  input: unknown,
  localeValue: unknown,
): Promise<AffiliateOnboardingResult> {
  const locale = parseAffiliateLocale(localeValue);
  const email = isRecord(input) && typeof input.email === "string"
    ? input.email.trim().toLowerCase()
    : "";
  const password = isRecord(input) && typeof input.password === "string"
    ? input.password
    : "";

  if (!locale || !EMAIL_PATTERN.test(email) || !password) {
    return {
      ok: false,
      error: {
        code: "invalid-input",
        fields: [
          ...(!EMAIL_PATTERN.test(email) ? (["email"] as const) : []),
          ...(!password ? (["password"] as const) : []),
        ],
      },
    };
  }

  try {
    const response = await loginAffiliateDto(locale, { email, password });
    await setAffiliateAccessToken(response.data.token);
    return { ok: true, nextStep: response.data.next_step };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return {
        ok: false,
        error: { code: "invalid-credentials", message: error.message },
      };
    }
    if (error instanceof ApiError && error.status === 429) {
      return {
        ok: false,
        error: { code: "rate-limited", message: error.message },
      };
    }
    if (error instanceof ApiError && error.status === 422) {
      return {
        ok: false,
        error: { code: "invalid-input", message: error.message },
      };
    }
    return { ok: false, error: { code: "service-unavailable" } };
  }
}
