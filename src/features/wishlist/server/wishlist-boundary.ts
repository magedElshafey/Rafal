import "server-only";

import type { Locale } from "next-intl";

import { getAccessToken } from "@/features/auth/server/auth-session";
import { mapProductListResponse } from "@/features/products/api/product-mappers";
import {
  addWishlistProductDto,
  getWishlistCountDto,
  getWishlistPageDto,
  removeWishlistProductDto,
} from "@/features/wishlist/api/wishlist-api.server";
import type {
  WishlistCount,
  WishlistPage,
} from "@/features/wishlist/types/wishlist.types";

export class WishlistAuthenticationError extends Error {
  constructor() {
    super("An authenticated session is required for Wishlist access.");
    this.name = "WishlistAuthenticationError";
  }
}

async function requireAccessToken(): Promise<string> {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new WishlistAuthenticationError();
  return accessToken;
}

function assertSuccessfulResponse(response: { success: boolean }): void {
  if (!response.success) {
    throw new Error("The Wishlist API returned an unsuccessful response.");
  }
}

export async function getWishlistPage(
  locale: Locale,
  page: number,
): Promise<WishlistPage> {
  const accessToken = await requireAccessToken();
  const response = await getWishlistPageDto(accessToken, locale, page);
  assertSuccessfulResponse(response);
  const result = mapProductListResponse(response);
  return { ...result, items: [...result.items, ...(response.unavailable ?? []).map(item => ({
    id: String(item.id), slug: item.slug, name: item.name, imageUrl: item.imageUrl, secondaryImageUrl: null,
    isWishlisted: true, countryUnavailable: true, inStock: false, categoryId: 0, personalizable: false,
    price: 0, quickAdd: { kind: "select-options" as const }, ratingAverage: 0, reviewsCount: 0, salesCount: 0, subcategory: "",
  }))] };
}

export async function setWishlistProductState(
  locale: Locale,
  productId: number,
  wishlisted: boolean,
): Promise<void> {
  const accessToken = await requireAccessToken();
  const response = wishlisted
    ? await addWishlistProductDto(accessToken, locale, productId)
    : await removeWishlistProductDto(accessToken, locale, productId);
  assertSuccessfulResponse(response);
}

export async function getWishlistCount(
  locale: Locale,
): Promise<WishlistCount> {
  const accessToken = await requireAccessToken();
  const response = await getWishlistCountDto(accessToken, locale);
  assertSuccessfulResponse(response);
  return response.data;
}
