import type { CountryCode } from "@/i18n/routing";
import { normalizeSaudiMobile } from "@/lib/phone/saudi-mobile";

export const mobileCallingCodes = { SA: "+966", AE: "+971" } as const;

// Country-specific mobile validation; never reinterpret an explicit foreign code.
export function normalizeStoreMobile(value: string, country: CountryCode = "SA"): string | null {
  const compact = value.trim().replace(/[\s().-]/g, "");
  const international = compact.replace(/^00/, "+");
  if (/^(?:\+?971)/.test(international)) {
    const national = international.replace(/^\+?971/, "");
    return /^5[024568]\d{7}$/.test(national) ? `+971${national}` : null;
  }
  if (/^(?:\+?966)/.test(international)) return normalizeSaudiMobile(compact);
  if (/^\+/.test(international)) return null;
  if (country === "SA") return normalizeSaudiMobile(compact);
  const national = compact.replace(/^0/, "");
  return /^5[024568]\d{7}$/.test(national) ? `+971${national}` : null;
}

export function mobileCountry(value: string, fallback: CountryCode = "SA"): CountryCode {
  // Preserve the explicit calling code while the national number is being edited.
  const compact = value.trim().replace(/[\s().-]/g, "").replace(/^00/, "+");
  if (/^\+?971/.test(compact)) return "AE";
  if (/^\+?966/.test(compact)) return "SA";
  return fallback;
}

export const isValidStoreMobile = (value: string) => normalizeStoreMobile(value) !== null;
export const formatStoreMobileForInput = (value: string) => normalizeStoreMobile(value) ?? value;
export const formatStoreMobileForDisplay = (value: string) => {
  const normalized = normalizeStoreMobile(value);
  return normalized ? `${normalized.slice(0, 4)} ${normalized.slice(4, 6)} ${normalized.slice(6, 9)} ${normalized.slice(9)}` : value;
};
