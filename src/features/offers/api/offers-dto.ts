import type { ProductDto, ProductListMetaDto } from "@/features/products/api/product-dto";
import type { CurrencyDto } from "@/lib/api/currency-dto";

export type CouponDto = {
  currency: CurrencyDto;
  code: string;
  name: string;
  description: string;
  type: "percent" | "fixed";
  value: string;
  max_discount_amount: string | null;
  min_order_amount: string | null;
  ends_at: string | null;
  estimated_discount: string;
};

export type OffersDto = {
  success: true;
  message: string;
  data: {
    coupons: CouponDto[];
    discounted_products: { data: readonly ProductDto[]; meta: ProductListMetaDto };
  };
};
