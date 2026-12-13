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

const legacyCartCookies = [cartCookie("SA"), cartCookie("AE")];

export async function getGuestCartToken(country: CountryCode = mainStoreCode): Promise<string | null> {
  const jar = await cookies();
  const candidates = [GUEST_CART_TOKEN_COOKIE_NAME, cartCookie(mainStoreCode), cartCookie(country), ...legacyCartCookies];
  for (const name of new Set(candidates)) {
    const value = jar.get(name)?.value;
    if (value && isValidCartToken(value)) return value;
  }
  return null;
}

export async function persistGuestCartToken(token: string, _country: CountryCode = mainStoreCode): Promise<void> {
  void _country; // Existing callers pass the route country. The token is shared.
  if (!isValidCartToken(token)) throw new GuestCartSessionError();
  try {
    const jar = await cookies();
    jar.set(GUEST_CART_TOKEN_COOKIE_NAME, token, {
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    for (const name of legacyCartCookies) jar.delete(name);
  } catch {
    throw new GuestCartSessionError();
  }
}

export async function deleteGuestCartToken(_country: CountryCode = mainStoreCode): Promise<void> {
  void _country; // Existing callers pass the route country. The token is shared.
  try {
    const jar = await cookies();
    jar.delete(GUEST_CART_TOKEN_COOKIE_NAME);
    for (const name of legacyCartCookies) jar.delete(name);
  } catch {
    throw new GuestCartSessionError();
  }
}
