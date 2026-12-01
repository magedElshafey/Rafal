"use server";

import { hasLocale } from "next-intl";

import { mapProtectedAuthActionError } from "@/features/auth/actions/auth-action-utils";
import {
  applyCouponToCurrentCart,
  removeCouponFromCurrentCart,
} from "@/features/cart/server/cart-boundary";
import type {
  CartCouponMutationResult,
  CartCouponError,
} from "@/features/cart/types/cart.types";
import { routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api/api-error";

async function mapCouponActionError(
  error: unknown,
): Promise<CartCouponError> {
  if (error instanceof ApiError && [400, 403, 409, 422].includes(error.status)) {
    const details = error.details;
    const messages = details && typeof details === "object" && "code" in details ? details.code : undefined;
    const message = Array.isArray(messages) ? messages[0] : undefined;
    // Only bounded plain coupon business feedback; never raw exceptions or HTML.
    const safe = typeof message === "string" && message.trim() && message.length <= 500 &&
      !/[<>\u0000-\u001f]|SQLSTATE|exception|stack trace|vendor[\\/]|\bat\s+\S+\s*\(/i.test(message);
    return { code: "rejected", ...(safe ? { message: message.trim() } : {}) };
  }

  const failure = await mapProtectedAuthActionError(error);
  if (failure.error.code === "unauthorized") {
    return { code: "unauthorized" };
  }
  if (failure.error.code === "invalid-input") {
    return { code: "rejected" };
  }
  return { code: "service-unavailable" };
}

function isSupportedLocale(value: unknown): value is (typeof routing.locales)[number] {
  return typeof value === "string" && hasLocale(routing.locales, value);
}

export async function applyCartCoupon(
  code: unknown,
  locale: unknown,
): Promise<CartCouponMutationResult> {
  if (typeof code !== "string" || !isSupportedLocale(locale)) {
    return { ok: false, error: { code: "invalid-input" } };
  }

  const normalizedCode = code.trim();
  if (!normalizedCode) {
    return { ok: false, error: { code: "invalid-input" } };
  }

  try {
    return {
      ok: true,
      cart: await applyCouponToCurrentCart(normalizedCode, locale),
    };
  } catch (error) {
    return { ok: false, error: await mapCouponActionError(error) };
  }
}

export async function removeCartCoupon(
  locale: unknown,
): Promise<CartCouponMutationResult> {
  if (!isSupportedLocale(locale)) {
    return { ok: false, error: { code: "invalid-input" } };
  }

  try {
    return { ok: true, cart: await removeCouponFromCurrentCart(locale) };
  } catch (error) {
    return { ok: false, error: await mapCouponActionError(error) };
  }
}
