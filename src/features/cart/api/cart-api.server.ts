import "server-only";

import type { Locale } from "next-intl";

import type {
  AddCartItemDto,
  ApplyCartCouponDto,
  CartResponseDto,
  UpdateCartGiftDto,
  UpdateCartItemDto,
} from "@/features/cart/api/cart-dto";
import { cartContractEndpoints } from "@/features/cart/api/cart-dto";
import {
  parseCartResponse,
} from "@/features/cart/api/parse-cart-dto";
import {
  getCartAddResponseFacts,
  type CartAddDiagnostics,
} from "@/features/cart/server/cart-add-diagnostics";
import { serverApi } from "@/lib/api/server-api";
import { parseCartRecommendationsResponse } from "./parse-cart-recommendations";
import { getStoreRoute } from "@/i18n/routing";
import { ApiError } from "@/lib/api/api-error";

export type CartTransportIdentity =
  | { kind: "guest"; token: string | null }
  | { kind: "authenticated"; bearerToken: string };

function getIdentityHeaders(identity: CartTransportIdentity): HeadersInit {
  if (identity.kind === "authenticated") {
    return { Authorization: `Bearer ${identity.bearerToken}` };
  }
  return identity.token ? { "X-Cart-Token": identity.token } : {};
}

async function cartRequest<TBody = unknown>({
  body,
  identity,
  method,
  path,
  locale,
  query,
  diagnostics,
  allowOtherCountry = false,
}: {
  body?: TBody;
  identity: CartTransportIdentity;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  locale: Locale;
  query?: { city_id: number };
  diagnostics?: CartAddDiagnostics;
  allowOtherCountry?: boolean;
}): Promise<CartResponseDto> {
  diagnostics?.stage("laravel-request-start");
  const payload = await serverApi.request<unknown, TBody>({ locale,
    path,
    method,
    headers: { ...getIdentityHeaders(identity), "Accept-Language": locale },
    body,
    query,
  });
  diagnostics?.stage("laravel-response", getCartAddResponseFacts(payload));
  const response = parseCartResponse(payload);
  if (!allowOtherCountry && response.data.country_code !== getStoreRoute(locale).country) {
    throw new ApiError({ status: 409, code: "cart-country-conflict", message: "Cart belongs to another country." });
  }
  if (response.data.currency.code !== response.data.totals.currency) {
    throw new Error("Cart projection does not match the selected store.");
  }
  diagnostics?.stage("parse-complete");
  return response;
}

export function getCartDto(
  identity: CartTransportIdentity,
  locale: Locale,
  cityId?: number,
  allowOtherCountry = false,
) {
  return cartRequest({
    identity,
    locale,
    path: cartContractEndpoints.current,
    query: cityId === undefined ? undefined : { city_id: cityId },
    allowOtherCountry,
  });
}

export async function getCartRecommendationsDto(
  identity: CartTransportIdentity,
  locale: Locale,
  signal?: AbortSignal,
) {
  const payload = await serverApi.request<unknown>({
    locale,
    path: "/cart/recommendations",
    headers: getIdentityHeaders(identity),
    signal,
  });
  return parseCartRecommendationsResponse(payload);
}

export function addCartItemDto(
  identity: CartTransportIdentity,
  locale: Locale,
  body: AddCartItemDto,
  diagnostics?: CartAddDiagnostics,
) {
  return cartRequest({ identity, locale, path: cartContractEndpoints.items, method: "POST", body, diagnostics });
}

export function updateCartItemDto(identity: CartTransportIdentity, locale: Locale, lineId: number, body: UpdateCartItemDto) {
  return cartRequest({ identity, locale, path: `${cartContractEndpoints.items}/${lineId}`, method: "PATCH", body });
}

export function removeCartItemDto(identity: CartTransportIdentity, locale: Locale, lineId: number) {
  return cartRequest({ identity, locale, path: `${cartContractEndpoints.items}/${lineId}`, method: "DELETE" });
}

export function clearCartDto(identity: CartTransportIdentity, locale: Locale) {
  return cartRequest({ identity, locale, path: cartContractEndpoints.current, method: "DELETE" });
}

export function updateCartGiftDto(
  identity: CartTransportIdentity,
  locale: Locale,
  body: UpdateCartGiftDto,
) {
  return cartRequest({ identity, locale, path: cartContractEndpoints.gift, method: "PUT", body });
}

export function applyCartCouponDto(
  identity: CartTransportIdentity,
  locale: Locale,
  body: ApplyCartCouponDto,
) {
  return cartRequest({
    identity,
    locale,
    path: cartContractEndpoints.coupon,
    method: "POST",
    body,
  });
}

export function removeCartCouponDto(
  identity: CartTransportIdentity,
  locale: Locale,
) {
  return cartRequest({
    identity,
    locale,
    path: cartContractEndpoints.coupon,
    method: "DELETE",
  });
}

export async function mergeGuestCartDto(
  bearerToken: string,
  guestCartToken: string,
  locale: Locale,
): Promise<CartResponseDto> {
  const payload = await serverApi.request<unknown>({ locale,
    path: cartContractEndpoints.merge,
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "X-Cart-Token": guestCartToken,
      "Accept-Language": locale,
    },
  });
  const response = parseCartResponse(payload);
  if (response.data.currency.code !== response.data.totals.currency) {
    throw new Error("Merged cart projection does not match the selected store.");
  }
  return response;
}
