import "server-only";

import { cookies } from "next/headers";

export const AFFILIATE_ACCESS_TOKEN_COOKIE_NAME =
  "rafal_affiliate_access_token";

const AFFILIATE_ACCESS_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
const affiliateCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};

export async function getAffiliateAccessToken(): Promise<string | null> {
  return (
    (await cookies()).get(AFFILIATE_ACCESS_TOKEN_COOKIE_NAME)?.value || null
  );
}

export async function setAffiliateAccessToken(accessToken: string): Promise<void> {
  (await cookies()).set(AFFILIATE_ACCESS_TOKEN_COOKIE_NAME, accessToken, {
    ...affiliateCookieOptions,
    maxAge: AFFILIATE_ACCESS_TOKEN_MAX_AGE_SECONDS,
  });
}

export async function clearAffiliateAccessToken(): Promise<void> {
  (await cookies()).set(AFFILIATE_ACCESS_TOKEN_COOKIE_NAME, "", {
    ...affiliateCookieOptions,
    maxAge: 0,
  });
}
