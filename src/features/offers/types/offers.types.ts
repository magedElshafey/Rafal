import type { PaginatedListingProducts } from "@/features/products/types/product-listing.types";
import type { CurrencyDto } from "@/lib/api/currency-dto";

export type Coupon = {
  currency: CurrencyDto;
  code: string;
  name: string;
  description: string;
  type: "percent" | "fixed";
  value: string;
  maxDiscountAmount: string | null;
  minOrderAmount: string | null;
  endsAt: string | null;
};

export type Offers = {
  coupons: Coupon[];
  discountedProducts: PaginatedListingProducts;
};
