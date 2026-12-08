import "server-only";

import type { Locale } from "next-intl";

import { mapCategoryDto } from "@/features/categories/api/category-mapper";
import type {
  Category,
  CategoryChildDto,
  CategoryDto,
} from "@/features/categories/types";
import { resolveBannerSlots } from "@/features/home/api/banner-mapper";
import type { BannerDto, BannerPosition, BannerSlots } from "@/features/home/types";
import type { ProductDto } from "@/features/products/api/product-dto";
import { optionalAuthProductRead } from "@/features/products/api/optional-auth-product-read";
import { mapProductDtoToListingProduct } from "@/features/products/api/product-mappers";
import { parseProductDto } from "@/features/products/api/parse-product-dto";
import type { ListingProduct } from "@/features/products/types/product-listing.types";
import { baseLanguages, getStoreRoute, type CountryCode, type Language } from "@/i18n/routing";

type TestimonialDto = {
  id: number;
  name: string;
  title: string;
  comment: string;
  rating: number;
  avatar_url: string | null;
  created_at: string;
};

type LocalizedTextDto = Partial<Record<Language, string | null>>;

type WhyRafalDto = {
  key: string;
  title: LocalizedTextDto;
  subtitle: LocalizedTextDto;
  icon_url: string | null;
};

export type HomeTestimonial = {
  id: number;
  name: string;
  title: string;
  comment: string;
  rating: number;
  avatarUrl: string | null;
  createdAt: string;
};

export type WhyRafalItem = {
  key: string;
  title: string;
  subtitle: string;
  iconUrl: string | null;
};

type HomeLocationEntityDto = {
  id: number;
  name: string;
};

type HomeLocationDto = {
  in_coverage: boolean;
  city: HomeLocationEntityDto | null;
  region: HomeLocationEntityDto | null;
  warehouse_id: number | null;
  message: string | null;
};

type HomeDataDto = {
  location: HomeLocationDto;
  banners: readonly BannerDto[];
  categories: readonly CategoryDto[];
  new_arrivals: readonly ProductDto[];
  on_discount: readonly ProductDto[];
  personalizable: readonly ProductDto[];
  featured: readonly ProductDto[];
  best_sellers: readonly ProductDto[];
  testimonials: readonly TestimonialDto[];
  why_rafal: readonly WhyRafalDto[];
};

type HomeResponseDto = {
  success: boolean;
  message: string;
  data: HomeDataDto;
};

export type HomeLocationEntity = {
  id: number;
  name: string;
};

export type HomeLocation = {
  inCoverage: boolean;
  city: HomeLocationEntity | null;
  region: HomeLocationEntity | null;
  warehouseId: number | null;
  message: string | null;
};

export type HomeData = {
  location: HomeLocation;
  banners: BannerSlots;
  categories: readonly Category[];
  newArrivals: readonly ListingProduct[];
  onDiscount: readonly ListingProduct[];
  personalizable: readonly ListingProduct[];
  featured: readonly ListingProduct[];
  bestSellers: readonly ListingProduct[];
  testimonials: readonly HomeTestimonial[];
  whyRafal: readonly WhyRafalItem[];
};

class HomeContractError extends Error {
  constructor(path: string, expected: string) {
    super(
      'Invalid Home API payload at "' + path + '": expected ' + expected + ".",
    );
    this.name = "HomeContractError";
  }
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new HomeContractError(path, "an object");
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new HomeContractError(path, "an array");
  }
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") {
    throw new HomeContractError(path, "a string");
  }
  return value;
}

function nonEmptyString(value: unknown, path: string): string {
  const parsed = string(value, path);
  if (parsed.trim() === "") {
    throw new HomeContractError(path, "a non-empty string");
  }
  return parsed;
}

function nullableString(value: unknown, path: string): string | null {
  return value === null ? null : string(value, path);
}

function nullableNonEmptyString(value: unknown, path: string): string | null {
  return value === null ? null : nonEmptyString(value, path);
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new HomeContractError(path, "a boolean");
  }
  return value;
}

function positiveInteger(value: unknown, path: string): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0
  ) {
    throw new HomeContractError(path, "a safe positive integer");
  }
  return value;
}

function nonNegativeInteger(value: unknown, path: string): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    throw new HomeContractError(path, "a safe non-negative integer");
  }
  return value;
}

function nullablePositiveInteger(
  value: unknown,
  path: string,
): number | null {
  return value === null ? null : positiveInteger(value, path);
}

function parseLocationEntity(
  value: unknown,
  path: string,
): HomeLocationEntityDto | null {
  if (value === null) return null;

  const source = record(value, path);
  return {
    id: positiveInteger(source.id, path + ".id"),
    name: string(source.name, path + ".name"),
  };
}

function parseBannerPosition(value: unknown, path: string): BannerPosition {
  if (
    value === "hero" ||
    value === "men" ||
    value === "gifts" ||
    value === "loyalty"
  ) {
    return value;
  }
  throw new HomeContractError(path, '"hero", "men", "gifts", or "loyalty"');
}

function parseBannerDestination(source: Record<string, unknown>, path: string) {
  try {
    return {
      product_id: nullablePositiveInteger(source.product_id ?? null, path + ".product_id"),
      category_id: nullablePositiveInteger(source.category_id ?? null, path + ".category_id"),
      product_slug: nullableString(source.product_slug ?? null, path + ".product_slug"),
      category_slug: nullableString(source.category_slug ?? null, path + ".category_slug"),
    };
  } catch {
    // Invalid navigation must not discard an otherwise usable banner image.
    return { product_id: null, category_id: null, product_slug: null, category_slug: null };
  }
}

function parseBanner(value: unknown, path: string): BannerDto {
  const source = record(value, path);
  return {
    id: positiveInteger(source.id, path + ".id"),
    title: string(source.title, path + ".title"),
    image_url: nonEmptyString(source.image_url, path + ".image_url"),
    image_url_en: nullableNonEmptyString(source.image_url_en ?? null, path + ".image_url_en"),
    link_url: nullableString(source.link_url, path + ".link_url"),
    sort_order: nonNegativeInteger(source.sort_order, path + ".sort_order"),
    position: parseBannerPosition(source.position, path + ".position"),
    ...parseBannerDestination(source, path),
  };
}

function parseCategoryChild(
  value: unknown,
  path: string,
): CategoryChildDto {
  const source = record(value, path);
  return {
    id: positiveInteger(source.id, path + ".id"),
    name: string(source.name, path + ".name"),
    slug: string(source.slug, path + ".slug"),
    description: nullableString(source.description, path + ".description"),
    image_url: nullableNonEmptyString(source.image_url, path + ".image_url"),
    sort_order: nonNegativeInteger(source.sort_order, path + ".sort_order"),
  };
}

function parseCategory(value: unknown, path: string): CategoryDto {
  const source = record(value, path);
  return {
    ...parseCategoryChild(source, path),
    children: array(source.children, path + ".children").map((child, index) =>
      parseCategoryChild(child, path + ".children[" + index + "]"),
    ),
  };
}

function parseProducts(
  value: unknown,
  path: string,
): readonly ProductDto[] {
  return parseSectionItems(value, path, parseProductDto);
}

// Home shelves are independent: keep valid rows in backend order while a bad
// row/section is omitted. The response envelope and location stay strict.
function parseSectionItems<T>(
  value: unknown,
  path: string,
  parseItem: (value: unknown, path: string) => T,
): readonly T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    console.error("[home:contract] omitted malformed section", { path });
    return [];
  }
  return value.flatMap((item, index) => {
    const itemPath = `${path}[${index}]`;
    try {
      return [parseItem(item, itemPath)];
    } catch {
      console.error("[home:contract] omitted malformed item", { path: itemPath });
      return [];
    }
  });
}

function parseTestimonial(value: unknown, path: string): TestimonialDto {
  const source = record(value, path);
  const rating = positiveInteger(source.rating, path + ".rating");
  if (rating > 5) {
    throw new HomeContractError(path + ".rating", "an integer from 1 to 5");
  }
  return {
    id: positiveInteger(source.id, path + ".id"),
    name: nonEmptyString(source.name, path + ".name"),
    title: string(source.title, path + ".title"),
    comment: nonEmptyString(source.comment, path + ".comment"),
    rating,
    avatar_url: nullableString(source.avatar_url, path + ".avatar_url"),
    created_at: string(source.created_at, path + ".created_at"),
  };
}

function parseLocalizedText(value: unknown, path: string): LocalizedTextDto {
  const source = record(value, path);
  const localized: LocalizedTextDto = {};
  for (const locale of baseLanguages) {
    if (Object.prototype.hasOwnProperty.call(source, locale)) {
      localized[locale] = nullableString(source[locale], path + "." + locale);
    }
  }
  return localized;
}

function parseWhyRafal(value: unknown, path: string): WhyRafalDto {
  const source = record(value, path);
  return {
    key: nonEmptyString(source.key, path + ".key"),
    title: parseLocalizedText(source.title, path + ".title"),
    subtitle: parseLocalizedText(source.subtitle, path + ".subtitle"),
    icon_url: nullableString(source.icon_url, path + ".icon_url"),
  };
}

function resolveLocalizedText(value: LocalizedTextDto, locale: Locale): string {
  const requested = value[getStoreRoute(locale).language];
  if (requested?.trim()) return requested;
  return value.ar?.trim() ? value.ar : "";
}

function parseHomeResponse(value: unknown): HomeResponseDto {
  const response = record(value, "response");
  const data = record(response.data, "response.data");
  const location = record(data.location, "response.data.location");

  return {
    success: boolean(response.success, "response.success"),
    message: string(response.message, "response.message"),
    data: {
      location: {
        in_coverage: boolean(
          location.in_coverage,
          "response.data.location.in_coverage",
        ),
        city: parseLocationEntity(
          location.city,
          "response.data.location.city",
        ),
        region: parseLocationEntity(
          location.region,
          "response.data.location.region",
        ),
        warehouse_id: nullablePositiveInteger(
          location.warehouse_id,
          "response.data.location.warehouse_id",
        ),
        message: nullableString(
          location.message,
          "response.data.location.message",
        ),
      },
      banners: parseSectionItems(data.banners, "response.data.banners", parseBanner),
      categories: parseSectionItems(data.categories, "response.data.categories", parseCategory),
      new_arrivals: parseProducts(
        data.new_arrivals,
        "response.data.new_arrivals",
      ),
      on_discount: parseProducts(
        data.on_discount,
        "response.data.on_discount",
      ),
      personalizable: parseProducts(
        data.personalizable,
        "response.data.personalizable",
      ),
      featured: parseProducts(data.featured, "response.data.featured"),
      best_sellers: parseProducts(data.best_sellers, "response.data.best_sellers"),
      testimonials: parseSectionItems(data.testimonials, "response.data.testimonials", parseTestimonial),
      why_rafal: parseSectionItems(data.why_rafal, "response.data.why_rafal", parseWhyRafal),
    },
  };
}

function mapProducts(
  products: readonly ProductDto[],
  country?: CountryCode,
  currency?: string,
): readonly ListingProduct[] {
  return products.flatMap((product) => {
    const mapped = !country || (product.country_code === country && product.currency === currency)
      ? mapProductDtoToListingProduct(product) : null;
    return mapped ? [mapped] : [];
  });
}

export async function getHomeData(
  cityId: number | null,
  locale: Locale,
  country?: CountryCode,
  currency?: string,
): Promise<HomeData> {
  if (cityId !== null && (!Number.isSafeInteger(cityId) || cityId <= 0)) {
    throw new TypeError("Invalid Home city ID");
  }

  const response = parseHomeResponse(
    await optionalAuthProductRead(locale, {
      path: "/home",
      ...(country && { country, cache: "no-store" }),
      query: cityId === null ? undefined : { city_id: cityId },
    }),
  );

  if (!response.success) {
    throw new HomeContractError("response.success", "true");
  }

  return {
    location: {
      inCoverage: response.data.location.in_coverage,
      city: response.data.location.city,
      region: response.data.location.region,
      warehouseId: response.data.location.warehouse_id,
      message: response.data.location.message,
    },
    banners: resolveBannerSlots(country && getStoreRoute(locale).language === "en"
      ? response.data.banners.flatMap((banner) => banner.image_url_en ? [{ ...banner, image_url: banner.image_url_en }] : [])
      : response.data.banners),
    categories: response.data.categories.map(mapCategoryDto),
    newArrivals: mapProducts(response.data.new_arrivals, country, currency),
    onDiscount: mapProducts(response.data.on_discount, country, currency),
    personalizable: mapProducts(response.data.personalizable, country, currency),
    featured: mapProducts(response.data.featured, country, currency),
    bestSellers: mapProducts(response.data.best_sellers, country, currency),
    testimonials: response.data.testimonials.map((item) => ({
      id: item.id,
      name: item.name,
      title: item.title,
      comment: item.comment,
      rating: item.rating,
      avatarUrl: item.avatar_url,
      createdAt: item.created_at,
    })),
    whyRafal: response.data.why_rafal.flatMap((item) => {
      const title = resolveLocalizedText(item.title, locale);
      const subtitle = resolveLocalizedText(item.subtitle, locale);
      return title || subtitle
        ? [{ key: item.key, title, subtitle, iconUrl: item.icon_url }]
        : [];
    }),
  };
}
