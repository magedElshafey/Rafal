import "server-only";

import { cookies } from "next/headers";
import { mainStoreCode, type CountryCode } from "@/i18n/routing";

const GUEST_CART_TOKEN_COOKIE_NAME = "rafal_cart_token";
const MAX_CART_TOKEN_LENGTH = 4_096;

export class GuestCartSessionError extends Error {
  constructor() {
    super("The guest Cart session could not be updated.");
    this.name = "GuestCartSessionError";
  }
}

function isValidCartToken(value: string): boolean {
  return value.length > 0 && value.length <= MAX_CART_TOKEN_LENGTH && !/[;\u0000-\u001F\u007F]/.test(value);
}

function cartCookie(country: CountryCode) {
  return `${GUEST_CART_TOKEN_COOKIE_NAME}_${country}`;
}

export async function getGuestCartToken(country: CountryCode = mainStoreCode): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(cartCookie(country))?.value ??
    (country === mainStoreCode ? jar.get(GUEST_CART_TOKEN_COOKIE_NAME)?.value : undefined);
  return value && isValidCartToken(value) ? value : null;
}

export async function persistGuestCartToken(token: string, country: CountryCode = mainStoreCode): Promise<void> {
  if (!isValidCartToken(token)) throw new GuestCartSessionError();
  try {
    const jar = await cookies();
    jar.set(cartCookie(country), token, {
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    if (country === mainStoreCode) jar.delete(GUEST_CART_TOKEN_COOKIE_NAME);
  } catch {
    throw new GuestCartSessionError();
  }
}

export async function migrateLegacyGuestCart() {
  const jar = await cookies();
  const legacy = jar.get(GUEST_CART_TOKEN_COOKIE_NAME)?.value;
  if (legacy && isValidCartToken(legacy) && !jar.get(cartCookie(mainStoreCode))) {
    await persistGuestCartToken(legacy, mainStoreCode);
  }
}

export async function deleteGuestCartToken(country: CountryCode = mainStoreCode): Promise<void> {
  try {
    const jar = await cookies();
    jar.delete(cartCookie(country));
    if (country === mainStoreCode) jar.delete(GUEST_CART_TOKEN_COOKIE_NAME);
  } catch {
    throw new GuestCartSessionError();
  }
}
