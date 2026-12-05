import "server-only";

import type { Locale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/api-error";
import { getAffiliateNextStepFromError } from "./affiliate-boundary";
import { getAffiliateAccessToken } from "./affiliate-session";
import { affiliateStepPath } from "../utils/affiliate-next-step";

// Used after the page's /me gate. A read never writes session cookies.
export async function readAffiliatePanelData<T>(locale: Locale, read: (token: string) => Promise<T>) {
  const token = await getAffiliateAccessToken();
  if (!token) {
    return redirect({ href: { pathname: "/affiliate/login", query: { state: "authentication-required" } }, locale });
  }
  try {
    return { data: await read(token) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return redirect({ href: { pathname: "/affiliate/login", query: { state: "panel-session-rejected" } }, locale });
    }
    const nextStep = getAffiliateNextStepFromError(error);
    if (nextStep === "change_password" || nextStep === "accept_terms") {
      return redirect({ href: affiliateStepPath(nextStep), locale });
    }
    return { error: error instanceof ApiError && error.status === 403 ? "restricted" : "unavailable" } as const;
  }
}
