import "server-only";

import type { Locale } from "next-intl";
import { getStoreRoute, type CountryCode } from "@/i18n/routing";

import {
  addCartItemDto,
  applyCartCouponDto,
  clearCartDto,
  getCartDto,
  removeCartCouponDto,
  removeCartItemDto,
  updateCartItemDto,
  updateCartGiftDto,
  type CartTransportIdentity,
} from "@/features/cart/api/cart-api.server";
import type {
  CartResponseDto,
  UpdateCartGiftDto,
} from "@/features/cart/api/cart-dto";
import { mapCartData } from "@/features/cart/api/cart-mapper";
import type { CartAddDiagnostics } from "@/features/cart/server/cart-add-diagnostics";
import { resolveCartTransportIdentity } from "@/features/cart/server/cart-auth-context";
import {
  deleteGuestCartToken,
  persistGuestCartToken,
} from "@/features/cart/server/guest-cart-session";
import type {
  AddCartLineInput,
  AddCartLineResult,
  CartMutationResult,
  CartSnapshot,
  UpdateCartGiftInput,
} from "@/features/cart/types/cart.types";
import { readGuestCityId } from "@/features/location/server/guest-city-session";

function assertSuccessfulResponse(response: CartResponseDto): CartResponseDto {
  if (!response.success) {
    throw new Error("The Cart API returned an unsuccessful response.");
  }
  return response;
}

async function syncGuestToken(
  identity: CartTransportIdentity,
  response: CartResponseDto,
  country: CountryCode,
  diagnostics?: CartAddDiagnostics,
) {
  if (identity.kind !== "guest" || !response.data.token) return;
  if (!identity.token) {
    diagnostics?.stage("token-persist-start");
    await persistGuestCartToken(response.data.token, country);
    diagnostics?.stage("token-persist-complete");
  } else if (response.data.token !== identity.token) {
    throw new Error("The Cart API unexpectedly rotated the guest token.");
  }
}

function positiveBackendId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export async function getCurrentCart(
  locale: Locale,
  cityId?: number,
): Promise<CartSnapshot> {
  const identity = await resolveCartTransportIdentity(getStoreRoute(locale).country);
  const response = assertSuccessfulResponse(
    await getCartDto(identity, locale, cityId),
  );
  return mapCartData(response.data);
}

export async function addLineToCurrentCart(
  input: AddCartLineInput,
  locale: Locale,
  diagnostics?: CartAddDiagnostics,
): Promise<AddCartLineResult> {
  const { country } = getStoreRoute(locale);
  const cityId = await readGuestCityId(country);
  diagnostics?.stage("city", { cityIdPresent: cityId !== null });
  if (!cityId) return { ok: false, error: { code: "location-required" } };

  const variantId = positiveBackendId(input.variantId);
  if (!variantId) return { ok: false, error: { code: "variant-invalid" } };

  diagnostics?.stage("identity-start");
  const identity = await resolveCartTransportIdentity(country);
  diagnostics?.stage("identity", {
    kind: identity.kind,
    hasExistingGuestToken: identity.kind === "guest" && identity.token !== null,
  });
  const response = assertSuccessfulResponse(
    await addCartItemDto(
      identity,
      locale,
      {
        product_variant_id: variantId,
        city_id: cityId,
        quantity: input.quantity,
        ...(input.personalization
          ? {
              personalization_text: input.personalization.text,
              personalization_language:
                input.personalization.language === "arabic" ? "ar" : "en",
            }
          : {}),
      },
      diagnostics,
    ),
  );
  if (identity.kind === "guest" && !identity.token && !response.data.token) {
    throw new Error(
      "Invalid Cart API payload: a newly created guest Cart must return a non-empty data.token.",
    );
  }
  await syncGuestToken(identity, response, country, diagnostics);
  const cart = mapCartData(response.data);
  diagnostics?.stage("success");
  return { ok: true, cart };
}

export async function updateCurrentCartLine(
  lineId: string,
  quantity: number,
  locale: Locale,
): Promise<CartMutationResult> {
  const backendLineId = positiveBackendId(lineId);
  if (!backendLineId) return { ok: false, error: { code: "invalid-input" } };
  const { country } = getStoreRoute(locale);
  const identity = await resolveCartTransportIdentity(country);
  // Editing an existing line must never establish a replacement Guest Cart.
  if (identity.kind === "guest" && !identity.token) return { ok: false, error: { code: "cart-session-failure" } };
  const response = assertSuccessfulResponse(
    await updateCartItemDto(identity, locale, backendLineId, { quantity }),
  );
  await syncGuestToken(identity, response, country);
  return { ok: true, cart: mapCartData(response.data) };
}

export async function removeCurrentCartLine(
  lineId: string,
  locale: Locale,
): Promise<CartMutationResult> {
  const backendLineId = positiveBackendId(lineId);
  if (!backendLineId) return { ok: false, error: { code: "invalid-input" } };
  const { country } = getStoreRoute(locale);
  const identity = await resolveCartTransportIdentity(country);
  if (identity.kind === "guest" && !identity.token) return { ok: false, error: { code: "cart-session-failure" } };
  const response = assertSuccessfulResponse(
    await removeCartItemDto(identity, locale, backendLineId),
  );
  await syncGuestToken(identity, response, country);
  return { ok: true, cart: mapCartData(response.data) };
}

export async function clearCurrentCart(
  locale: Locale,
): Promise<CartMutationResult> {
  const { country } = getStoreRoute(locale);
  const identity = await resolveCartTransportIdentity(country);
  const response = assertSuccessfulResponse(await clearCartDto(identity, locale));
  if (identity.kind === "guest" && identity.token) {
    await deleteGuestCartToken(country);
  }
  return { ok: true, cart: mapCartData(response.data) };
}

export async function updateCurrentCartGift(
  input: UpdateCartGiftInput,
  locale: Locale,
): Promise<CartSnapshot> {
  const { country } = getStoreRoute(locale);
  const identity = await resolveCartTransportIdentity(country);
  const body: UpdateCartGiftDto = input.kind === "disable-gift"
    ? {
        is_gift: false,
        gift_wrap: input.giftWrap,
        is_anonymous: input.isAnonymous,
        gift_card_text: input.message,
        gift_hide_price: input.hidePrice,
      }
    : {
        is_gift: true,
        gift_wrap: input.giftWrap,
        is_anonymous: input.isAnonymous,
        gift_card_text: input.message,
        ...(input.senderName === null ? {} : { gift_sender_name: input.senderName }),
        gift_hide_price: input.hidePrice,
        recipient: {
          name: input.recipient.name,
          phone: input.recipient.phone,
          city_id: input.recipient.cityId,
          district: input.recipient.district,
          street_details: input.recipient.streetDetails,
        },
      };
  const response = assertSuccessfulResponse(
    await updateCartGiftDto(identity, locale, body),
  );
  if (identity.kind === "guest" && !identity.token && !response.data.token) {
    throw new Error("A newly created guest Cart must return a token.");
  }
  await syncGuestToken(identity, response, country);
  return mapCartData(response.data);
}

export async function applyCouponToCurrentCart(
  code: string,
  locale: Locale,
): Promise<CartSnapshot> {
  const { country } = getStoreRoute(locale);
  const identity = await resolveCartTransportIdentity(country);
  const response = assertSuccessfulResponse(
    await applyCartCouponDto(identity, locale, { code }),
  );
  if (identity.kind === "guest" && response.data.token && response.data.token !== identity.token) {
    await persistGuestCartToken(response.data.token, country);
  }
  return mapCartData(response.data);
}

export async function removeCouponFromCurrentCart(
  locale: Locale,
): Promise<CartSnapshot> {
  const { country } = getStoreRoute(locale);
  const identity = await resolveCartTransportIdentity(country);
  const response = assertSuccessfulResponse(
    await removeCartCouponDto(identity, locale),
  );
  if (identity.kind === "guest" && response.data.token && response.data.token !== identity.token) {
    await persistGuestCartToken(response.data.token, country);
  }
  return mapCartData(response.data);
}
