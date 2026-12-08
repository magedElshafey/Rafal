import "server-only";

import type { Locale } from "next-intl";

import type {
  ProductDetailsResponseDto,
  ProductListResponseDto,
  ProductRecommendationsResponseDto,
} from "@/features/products/api/product-dto";
import {
  parseProductDetailsResponse,
  parseProductListResponse,
  parseProductRecommendationsResponse,
  ProductContractError,
} from "@/features/products/api/parse-product-dto";
import {
  createProductListQuery,
  type ProductListQueryInput,
} from "@/features/products/api/product-api-query";
import { optionalAuthProductRead } from "@/features/products/api/optional-auth-product-read";
import { getStoreRoute } from "@/i18n/routing";
import type { ProductDto } from "./product-dto";
import { resolveStoreContext } from "@/features/location/api/store-directory";

async function storeMatcher(locale: Locale) {
  if (process.env.RAFAL_MULTI_COUNTRY !== "1") return () => true;
  const { store } = await resolveStoreContext(locale);
  return (product: ProductDto) => !!store &&
    product.country_code === getStoreRoute(locale).country && product.currency === store.currency;
}

export type GetProductsRequest = ProductListQueryInput & {
  locale: Locale;
  signal?: AbortSignal;
};

export async function getProductsDto({
  categoryId,
  cityId,
  locale,
  maxPrice,
  minPrice,
  newArrival,
  onDiscount,
  page,
  perPage,
  personalizable,
  search,
  signal,
  sort,
}: GetProductsRequest): Promise<ProductListResponseDto> {
  const payload = await optionalAuthProductRead(locale, {
    path: "/products",
    query: createProductListQuery({
      categoryId,
      cityId,
      maxPrice,
      minPrice,
      newArrival,
      onDiscount,
      page,
      perPage,
      personalizable,
      search,
      sort,
    }),
    signal,
  });

  const response = parseProductListResponse(payload, process.env.RAFAL_MULTI_COUNTRY === "1");
  return { ...response, data: response.data.filter(await storeMatcher(locale)) };
}

export async function getProductBySlugDto({
  cityId,
  locale,
  signal,
  slug,
}: {
  cityId?: number;
  locale: Locale;
  signal?: AbortSignal;
  slug: string;
}): Promise<ProductDetailsResponseDto> {
  const payload = await optionalAuthProductRead(locale, {
    path: `/products/${encodeURIComponent(slug)}`,
    query: { city_id: cityId },
    signal,
  });

  const response = parseProductDetailsResponse(payload);
  if (!(await storeMatcher(locale))(response.data) || (response.data.country_code && !response.data.variants.length)) {
    // Only an explicit backend unavailability response establishes country
    // eligibility. A mismatched or malformed successful projection is a
    // contract failure, not evidence that the product is disabled here.
    throw new ProductContractError("response.data", "matching country, currency and valid sellable variants");
  }
  return response;
}

export async function getRelatedProductsDto({
  slug,
  locale,
  cityId,
  signal,
  kind = "related",
}: {
  slug: string;
  locale: Locale;
  cityId?: number;
  signal?: AbortSignal;
  kind?: "related" | "complementary";
}): Promise<ProductRecommendationsResponseDto> {
  const payload = await optionalAuthProductRead(locale, {
    path: `/products/${encodeURIComponent(slug)}/${kind}`,
    query: { city_id: cityId },
    signal,
  });
  const response = parseProductRecommendationsResponse(payload, process.env.RAFAL_MULTI_COUNTRY === "1");
  return { ...response, data: response.data.filter(await storeMatcher(locale)) };
}
