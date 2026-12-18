import type { CurrencyDto } from "@/lib/api/currency-dto";
import type { VariantAttributes } from "@/lib/variant-attributes";

export type ProductCategoryDto = {
  id: number;
  name: string;
  slug: string;
};

export type ProductWarehouseStockDto = {
  warehouse_id: number;
  /** Available physical stock; caps the PDP product limit. */
  quantity: number;
};

export type ProductImageDto = string;

export type ProductVariantDto = {
  is_sellable?: boolean;
  id: number;
  sku: string;
  attributes: VariantAttributes;
  effective_price: string;
  effective_price_incl_vat: string | null;
  discounted_price: string | null;
  discounted_price_incl_vat: string | null;
  images: readonly ProductImageDto[];
  warehouse_stocks: readonly ProductWarehouseStockDto[];
};

export type ProductDto = {
  country_code?: string;
  currency?: string;
  currencyDetails?: CurrencyDto;
  vat_rate?: number | null;
  available_countries?: readonly string[];
  id: number;
  /** Null or omitted uses public store settings; zero prevents adding quantity. */
  max_cart_item_quantity?: number | null;
  /** Effective storefront product-level cap across all cart configurations. */
  max_order_quantity?: number | null;
  sku: string;
  name: string;
  description: string | null;
  slug: string;
  base_price: string;
  price_incl_vat?: string | null;
  discounted_price_incl_vat?: string | null;
  discount_percentage: number | null;
  discount_end_at: string | null;
  badges: readonly string[];
  badge_keys?: readonly string[];
  is_personalizable: boolean;
  is_wishlist: boolean;
  personalization_max_length: number | null;
  personalization_languages: readonly string[] | null;
  personalization_fee: string | null;
  viewers_now: number;
  times_ordered: number;
  rating_average: number;
  reviews_count: number;
  images: readonly ProductImageDto[];
  category: ProductCategoryDto | null;
  variants: readonly ProductVariantDto[];
};

export type ProductListMetaDto = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

export type ProductListResponseDto = {
  success: boolean;
  message: string;
  data: readonly ProductDto[];
  meta: ProductListMetaDto;
};

export type ProductDetailsResponseDto = {
  success: boolean;
  message: string;
  data: ProductDto;
};

export type ProductRecommendationsResponseDto = {
  success: boolean;
  message: string;
  data: readonly ProductDto[];
};
