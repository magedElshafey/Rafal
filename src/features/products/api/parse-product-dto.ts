import type {
  ProductCategoryDto,
  ProductDetailsResponseDto,
  ProductDto,
  ProductImageDto,
  ProductListMetaDto,
  ProductListResponseDto,
  ProductRecommendationsResponseDto,
  ProductVariantDto,
  ProductWarehouseStockDto,
} from "@/features/products/api/product-dto";
import { createRuntimeValidators } from "@/lib/api/runtime-validation";
import { parseVariantAttributes, VariantAttributesContractError } from "@/lib/variant-attributes";
import { parseCurrencyDto } from "@/lib/api/currency-dto";
export class ProductContractError extends Error {
  constructor(path: string, expected: string) {
    super(`Invalid Product API payload at "${path}": expected ${expected}.`);
    this.name = "ProductContractError";
  }
}
const {
  parseArray,
  parseBoolean,
  parseFiniteNumber,
  parseNonEmptyString,
  parseNullableNumber,
  parseNullableString,
  parseRecord,
  parseString,
} = createRuntimeValidators(
  (path, expected) => new ProductContractError(path, expected),
);

function positiveInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new ProductContractError(path, "a positive integer");
  }
  return value;
}

function nonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new ProductContractError(path, "a non-negative integer");
  }
  return value;
}

function nullablePositiveInteger(value: unknown, path: string): number | null {
  return value == null ? null : positiveInteger(value, path);
}

function decimalString(value: unknown, path: string): string {
  const parsed = parseString(value, path);
  const numeric = Number(parsed);
  if (parsed.trim() === "" || !Number.isFinite(numeric) || numeric < 0) {
    throw new ProductContractError(path, "a non-negative decimal string");
  }
  return parsed;
}

function nullableDecimalString(value: unknown, path: string): string | null {
  return value === null || value === undefined
    ? null
    : decimalString(value, path);
}

function parseWarehouseStock(
  value: unknown,
  path: string,
): ProductWarehouseStockDto {
  const source = parseRecord(value, path);
  return {
    warehouse_id: positiveInteger(source.warehouse_id, `${path}.warehouse_id`),
    quantity: nonNegativeInteger(source.quantity, `${path}.quantity`),
  };
}

function parseImage(value: unknown, path: string): ProductImageDto {
  return parseNonEmptyString(value, path);
}

function parseImages(value: unknown, path: string): readonly ProductImageDto[] {
  if (!Array.isArray(value)) {
    console.error("[products:media] omitted malformed image collection", { path });
    return [];
  }
  return value.flatMap((image, index) => {
    try {
      return [parseImage(image, `${path}[${index}]`)];
    } catch (error) {
      if (!(error instanceof ProductContractError)) throw error;
      console.error("[products:media] omitted malformed image", { path, index });
      return [];
    }
  });
}

function parseVariant(value: unknown, path: string, scoped: boolean): ProductVariantDto {
  const source = parseRecord(value, path);
  if (source.is_sellable === false || (scoped && source.effective_price_incl_vat == null)) {
    throw new ProductContractError(path, "a sellable country variant with authoritative pricing");
  }
  return {
    ...(scoped && source.is_sellable === true && { is_sellable: true }),
    id: positiveInteger(source.id, `${path}.id`),
    sku: parseNonEmptyString(source.sku, `${path}.sku`),
    attributes: parseVariantAttributes(source.attributes, `${path}.attributes`),
    effective_price: decimalString(
      source.effective_price,
      `${path}.effective_price`,
    ),
    effective_price_incl_vat: nullableDecimalString(
      source.effective_price_incl_vat,
      `${path}.effective_price_incl_vat`,
    ),
    discounted_price: nullableDecimalString(
      source.discounted_price,
      `${path}.discounted_price`,
    ),
    discounted_price_incl_vat: nullableDecimalString(
      source.discounted_price_incl_vat,
      `${path}.discounted_price_incl_vat`,
    ),
    images: parseImages(source.images, `${path}.images`),
    warehouse_stocks: parseArray(
      source.warehouse_stocks ?? [],
      `${path}.warehouse_stocks`,
    ).map((stock, index) =>
      parseWarehouseStock(stock, `${path}.warehouse_stocks[${index}]`),
    ),
  };
}

function reportMalformedVariant({
  error,
  index,
  path,
  productId,
  productSlug,
  value,
}: {
  error: unknown;
  index: number;
  path: string;
  productId: number;
  productSlug: string;
  value: unknown;
}) {
  const variantId =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>).id
      : undefined;
  console.error("[products:variant-contract] excluded malformed variant", {
    productId,
    productSlug,
    variantIndex: index,
    variantId:
      typeof variantId === "number" || typeof variantId === "string"
        ? variantId
        : undefined,
    path,
    reason: error instanceof Error ? error.name : "invalid-variant",
  });
}

function parseVariants(
  value: unknown,
  path: string,
  product: { id: number; slug: string; scoped: boolean },
): readonly ProductVariantDto[] {
  const rows = parseArray(value, path);
  // Count raw IDs before isolation so a malformed duplicate cannot make a
  // previously ambiguous ID appear unique. Never pick the first duplicate.
  const idCounts = new Map<number, number>();
  for (const row of rows) {
    if (typeof row !== "object" || row === null || !("id" in row)) continue;
    if (typeof row.id === "number") idCounts.set(row.id, (idCounts.get(row.id) ?? 0) + 1);
  }
  return rows.flatMap((variant, index) => {
    const variantPath = `${path}[${index}]`;
    try {
      const parsed = parseVariant(variant, variantPath, product.scoped);
      if (idCounts.get(parsed.id) !== 1) {
        throw new ProductContractError(`${variantPath}.id`, "a unique variant ID");
      }
      return [parsed];
    } catch (error) {
      if (!(error instanceof ProductContractError) && !(error instanceof VariantAttributesContractError)) throw error;
      reportMalformedVariant({
        error,
        index,
        path: variantPath,
        productId: product.id,
        productSlug: product.slug,
        value: variant,
      });
      return [];
    }
  });
}

function parseCategory(
  value: unknown,
  path: string,
): ProductCategoryDto | null {
  if (value === null) return null;
  const source = parseRecord(value, path);
  return {
    id: positiveInteger(source.id, `${path}.id`),
    name: parseString(source.name, `${path}.name`),
    slug: parseString(source.slug, `${path}.slug`),
  };
}

export function parseProductDto(value: unknown, path = "product"): ProductDto {
  const source = parseRecord(value, path);
  const id = positiveInteger(source.id, `${path}.id`);
  const slug = parseString(source.slug, `${path}.slug`);
  const scoped = source.currency !== undefined;
  let countryFields = {};
  if (scoped) {
    let currency;
    try {
      currency = parseCurrencyDto(source.currency, `${path}.currency`);
    } catch {
      throw new ProductContractError(`${path}.currency`, "documented currency metadata");
    }
    const vatRate = source.vat_rate === undefined ? null : parseNullableNumber(source.vat_rate, `${path}.vat_rate`);
    if (vatRate !== null && vatRate < 0) throw new ProductContractError(path, "non-negative VAT rate");
    countryFields = {
      currency: currency.code,
      currencyDetails: currency,
      vat_rate: vatRate,
      available_countries: Array.isArray(source.available_countries)
        ? source.available_countries.filter((code): code is string => typeof code === "string" && /^[A-Z]{2}$/.test(code))
        : [],
    };
  }
  return {
    ...countryFields,
    id,
    ...(source.max_order_quantity === undefined ? {} : {
      max_order_quantity: source.max_order_quantity === null ? null
        : nonNegativeInteger(source.max_order_quantity, `${path}.max_order_quantity`),
    }),
    ...(source.max_cart_item_quantity === undefined
      ? {}
      : {
          max_cart_item_quantity:
            source.max_cart_item_quantity === null
              ? null
              : nonNegativeInteger(
                  source.max_cart_item_quantity,
                  `${path}.max_cart_item_quantity`,
                ),
        }),
    sku: parseString(source.sku, `${path}.sku`),
    name: parseString(source.name, `${path}.name`),
    description: parseNullableString(source.description, `${path}.description`),
    slug,
    base_price: decimalString(source.base_price, `${path}.base_price`),
    ...(source.price_incl_vat === undefined ? {} : {
      price_incl_vat: nullableDecimalString(source.price_incl_vat, `${path}.price_incl_vat`),
    }),
    ...(source.discounted_price_incl_vat === undefined ? {} : {
      discounted_price_incl_vat: nullableDecimalString(source.discounted_price_incl_vat, `${path}.discounted_price_incl_vat`),
    }),
    discount_percentage: parseNullableNumber(
      source.discount_percentage,
      `${path}.discount_percentage`,
    ),
    discount_end_at: parseNullableString(
      source.discount_end_at,
      `${path}.discount_end_at`,
    ),
    badges: parseArray(source.badges, `${path}.badges`).map((badge, index) =>
      parseString(badge, `${path}.badges[${index}]`),
    ),
    ...(Array.isArray(source.badge_keys) ? {
      badge_keys: source.badge_keys.map(key => typeof key === "string" ? key : ""),
    } : {}),
    is_personalizable: parseBoolean(
      source.is_personalizable,
      `${path}.is_personalizable`,
    ),
    is_wishlist: parseBoolean(source.is_wishlist, `${path}.is_wishlist`),
    personalization_max_length: nullablePositiveInteger(
      source.personalization_max_length,
      `${path}.personalization_max_length`,
    ),
    personalization_languages: source.personalization_languages == null ? null
      : parseArray(source.personalization_languages, `${path}.personalization_languages`)
        .map((language, index) => parseString(language, `${path}.personalization_languages[${index}]`)),
    personalization_fee: nullableDecimalString(
      source.personalization_fee,
      `${path}.personalization_fee`,
    ),
    viewers_now: nonNegativeInteger(source.viewers_now, `${path}.viewers_now`),
    times_ordered: nonNegativeInteger(
      source.times_ordered,
      `${path}.times_ordered`,
    ),
    rating_average: parseFiniteNumber(
      source.rating_average,
      `${path}.rating_average`,
    ),
    reviews_count: nonNegativeInteger(
      source.reviews_count,
      `${path}.reviews_count`,
    ),
    images: parseImages(source.images, `${path}.images`),
    category: parseCategory(source.category, `${path}.category`),
    variants: parseVariants(source.variants, `${path}.variants`, { id, slug, scoped }),
  };
}

function parseMeta(value: unknown, path: string): ProductListMetaDto {
  const source = parseRecord(value, path);
  return {
    current_page: positiveInteger(source.current_page, `${path}.current_page`),
    last_page: positiveInteger(source.last_page, `${path}.last_page`),
    per_page: positiveInteger(source.per_page, `${path}.per_page`),
    total: nonNegativeInteger(source.total, `${path}.total`),
  };
}

function parseCatalogueRows(value: unknown, scoped: boolean): ProductDto[] {
  return parseArray(value, "response.data").flatMap((product, index) => {
    try {
      const parsed = parseProductDto(product, `response.data[${index}]`);
      return scoped && (!parsed.currency || !parsed.variants.length) ? [] : [parsed];
    } catch (error) {
      if (!scoped || !(error instanceof ProductContractError)) throw error;
      console.error("[products:contract] omitted invalid catalogue row", { index });
      return [];
    }
  });
}

export function parseProductListResponse(
  value: unknown,
  scoped = false,
): ProductListResponseDto {
  const source = parseRecord(value, "response");
  return {
    success: parseBoolean(source.success, "response.success"),
    message: parseString(source.message, "response.message"),
    data: parseCatalogueRows(source.data, scoped),
    meta: parseMeta(source.meta, "response.meta"),
  };
}

export function parseProductDetailsResponse(
  value: unknown,
): ProductDetailsResponseDto {
  const source = parseRecord(value, "response");
  return {
    success: parseBoolean(source.success, "response.success"),
    message: parseString(source.message, "response.message"),
    data: parseProductDto(source.data, "response.data"),
  };
}

export function parseProductRecommendationsResponse(
  value: unknown,
  scoped = false,
): ProductRecommendationsResponseDto {
  const source = parseRecord(value, "response");
  return {
    success: parseBoolean(source.success, "response.success"),
    message: parseString(source.message, "response.message"),
    data: parseCatalogueRows(source.data, scoped),
  };
}
