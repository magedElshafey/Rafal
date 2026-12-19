export type CartCityDto = { id: number; name: string };
export type CartGiftRecipientDto = {
  name: string;
  phone: string;
  city: CartCityDto;
  district: string;
  street_details: string;
};

export type CartLineAvailabilityDto = {
  city_id: number;
  available: number;
  in_stock: boolean;
};

export type CartLineDto = {
  id: number;
  quantity: number;
  personalization: unknown | null;
  stock: { status: "ok" | "low" | "out_of_stock"; available: number };
  availability?: CartLineAvailabilityDto;
  product: {
    max_cart_item_quantity?: number;
    max_order_quantity?: number;
    id: number;
    name: string;
    slug: string;
    image: string | null;
    personalizable: boolean;
  };
  variant: {
    id: number;
    sku: string;
    attributes: VariantAttributes;
  };
  unit_regular_price: string;
  unit_price: string;
  discount_active: boolean;
  personalization_fee: string;
  line_total: string;
};

export type CartTotalsLineDto = {
  unit_regular_price: string;
  unit_price: string;
  discount_per_unit: string;
  quantity: number;
  line_subtotal: string;
  personalization_fee: string;
  line_total: string;
  discount_active: boolean;
};

export type CartCouponDto =
  | { code: string; applied: false; reason: string }
  | ({ code: string; applied: true; discount: string } & (
      | { type?: "fixed" | "percent"; name: string }
      | { type: "affiliate"; name?: string; percent: string }
    ));

export type CartDataDto = {
  country_code: string;
  currency: { code: string; symbol: string; decimals: number };
  token: string | undefined;
  city: CartCityDto | undefined;
  items_count: number;
  lines_count: number;
  items: readonly CartLineDto[];
  totals: {
    lines: readonly CartTotalsLineDto[];
    items_count: number;
    lines_count: number;
    subtotal: string;
    product_discount_total: string;
    personalization_total: string;
    coupon_discount: string;
    affiliate_discount?: string;
    discount_total?: string;
    first_order_discount?: { percent: string; amount: string; order_number_in_offer: number; orders_in_offer: number } | null;
    first_order_discount_amount?: string;
    free_shipping_by_products?: boolean;
    taxable_amount?: string;
    amount_due?: string;
    gift_wrap_fee: string;
    shipping_fee: string | null;
    free_shipping: {
      enabled: boolean;
      threshold: string | null;
      qualifies: boolean;
      remaining: string | null;
    };
    total: string;
    vat: { rate: string; included_amount: string };
    currency: string;
  };
  coupon: CartCouponDto | null;
  gift: {
    is_gift: boolean;
    is_anonymous: boolean;
    gift_message: string | null;
    sender_name?: string | null;
    card_text?: string | null;
    hide_price?: boolean;
    gift_wrap: boolean;
    recipient: CartGiftRecipientDto | null;
  };
};

export type CartResponseDto = { success: boolean; message: string; data: CartDataDto; meta?: { guest_cart_discarded?: boolean } };
export type AddCartItemDto = {
  product_variant_id: number;
  city_id: number;
  quantity: number;
  personalization_text?: string;
  personalization_language?: "ar" | "en";
};
export type UpdateCartItemDto = { quantity: number };
export type ApplyCartCouponDto = { code: string };
export type UpdateCartGiftDto =
  | {
      is_gift: false;
      gift_wrap: boolean;
      is_anonymous: boolean;
      gift_card_text: string | null;
      gift_hide_price: boolean;
    }
  | {
      is_gift: true;
      gift_wrap: boolean;
      is_anonymous: boolean;
      gift_card_text: string | null;
      gift_sender_name?: string;
      gift_hide_price: boolean;
      recipient: {
        name: string;
        phone: string;
        city_id: number;
        district: string;
        street_details: string;
      };
    };

export const cartContractEndpoints = {
  current: "/cart",
  items: "/cart/items",
  merge: "/cart/merge",
  coupon: "/cart/coupon",
  gift: "/cart/gift",
} as const;
import type { VariantAttributes } from "@/lib/variant-attributes";
