"use server";

import {
  logoutAffiliateDto,
} from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import { parseAffiliateLocale } from "@/features/affiliate-panel/actions/affiliate-action-utils";
import {
  clearAffiliateAccessToken,
  getAffiliateAccessToken,
} from "@/features/affiliate-panel/server/affiliate-session";
import { redirect } from "@/i18n/navigation";

export async function logoutAffiliate(formData: FormData): Promise<never> {
  const locale = parseAffiliateLocale(formData.get("locale"));
  if (!locale) throw new Error("Invalid Affiliate logout locale.");

  const token = await getAffiliateAccessToken();
  let remoteRevocationFailed = false;
  if (token) {
    try {
      await logoutAffiliateDto(locale, token);
    } catch {
      remoteRevocationFailed = true;
    }
  }
  await clearAffiliateAccessToken();

  return redirect({
    href: {
      pathname: "/affiliate/login",
      query: { state: remoteRevocationFailed ? "local-logout" : "logged-out" },
    },
    locale,
  });
}
