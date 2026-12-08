import "server-only";

import { getAccessToken } from "@/features/auth/server/auth-session";
import type { CartTransportIdentity } from "@/features/cart/api/cart-api.server";
import { getGuestCartToken } from "@/features/cart/server/guest-cart-session";
import type { CountryCode } from "@/i18n/routing";

export async function resolveCartTransportIdentity(country?: CountryCode): Promise<CartTransportIdentity> {
  const accessToken = await getAccessToken();
  if (accessToken) {
    return { kind: "authenticated", bearerToken: accessToken };
  }
  return { kind: "guest", token: await getGuestCartToken(country) };
}
