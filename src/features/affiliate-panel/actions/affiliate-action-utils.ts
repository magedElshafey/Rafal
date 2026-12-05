import "server-only";

import { hasLocale, type Locale } from "next-intl";

import { clearAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";
import type { AffiliateActionFailure } from "@/features/affiliate-panel/types/affiliate-panel.types";
import { routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api/api-error";

export function parseAffiliateLocale(value: unknown): Locale | null {
  return typeof value === "string" && hasLocale(routing.locales, value)
    ? value
    : null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function mapAffiliateActionError(
  error: unknown,
): Promise<AffiliateActionFailure> {
  if (error instanceof ApiError && error.status === 401) {
    await clearAffiliateAccessToken();
    return { ok: false, error: { code: "unauthorized", message: error.message } };
  }
  if (error instanceof ApiError && error.status === 429) {
    return { ok: false, error: { code: "rate-limited", message: error.message } };
  }
  if (error instanceof ApiError && error.status === 422) {
    return { ok: false, error: { code: "invalid-input", message: error.message } };
  }
  return { ok: false, error: { code: "service-unavailable" } };
}
