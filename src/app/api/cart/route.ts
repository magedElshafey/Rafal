import { hasLocale } from "next-intl";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";

import { getCurrentCart } from "@/features/cart/server/cart-boundary";
import { resolveCartTransportIdentity } from "@/features/cart/server/cart-auth-context";
import { getStoreRoute, mainStoreCode, routing } from "@/i18n/routing";
import { getPublicSettings } from "@/features/settings/server/public-settings-boundary";
import { ApiError } from "@/lib/api/api-error";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const locale = searchParams.get("locale");
  const cityIdValue = searchParams.get("cityId");
  if (!locale || !hasLocale(routing.locales, locale)) {
    return Response.json(
      { code: "invalid-locale" },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
  if (getStoreRoute(locale).country !== mainStoreCode && process.env.RAFAL_MULTI_COUNTRY !== "1") {
    return Response.json({ code: "store-feature-unavailable" }, { status: 403, headers: PRIVATE_NO_STORE_HEADERS });
  }

  const cityId = cityIdValue === null ? undefined : Number(cityIdValue);
  if (
    cityId !== undefined &&
    (!Number.isSafeInteger(cityId) || cityId <= 0)
  ) {
    return Response.json(
      { code: "invalid-city" },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  try {
    const reconcile = request.headers.get("X-Recommendation-Reconcile") === "1";
    const guest = reconcile && request.headers.get("X-Rafal-Cart-Mode") === "guest";
    const identity = guest ? await resolveCartTransportIdentity(getStoreRoute(locale).country) : null;
    const user = reconcile && !guest ? await getCurrentUser(locale) : null;
    if (reconcile && (guest ? identity?.kind !== "guest" || !identity.token : !user)) {
      return Response.json({ code: "account-unconfirmed" }, { status: 401, headers: PRIVATE_NO_STORE_HEADERS });
    }
    const [cart, settings] = await Promise.all([
      getCurrentCart(locale, cityId),
      cityId === undefined ? getPublicSettings(locale).catch(() => null) : Promise.resolve(null),
    ]);
    return Response.json({ ...cart, ...(cityId === undefined ? { maxCartItemQuantity: settings?.maxCartItemQuantity ?? null } : {}) }, {
      headers: { ...PRIVATE_NO_STORE_HEADERS, ...(user ? { "X-Rafal-Account-Id": user.id } : {}),
        ...(reconcile ? { "X-Rafal-Cart-Mode": guest ? "guest" : "authenticated" } : {}) },
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return Response.json({ code: "cart-country-conflict" }, { status: 409, headers: PRIVATE_NO_STORE_HEADERS });
    }
    return Response.json(
      { code: "service-unavailable" },
      { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
