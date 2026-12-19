import type { CustomerReturn } from "@/features/order-returns/api/laravel-returns";
import type { CurrencyDto } from "@/lib/api/currency-dto";
import type { parseReturnAggregate, parseReturnLineAggregates } from "@/features/order-returns/api/partial-return-dto";
import type { VariantAttributes } from "@/lib/variant-attributes";

export type OrderLoyaltyDto = {
  points_earned: number | null;
  earned_status: string | null;
  available_on: string | null;
  return_window_days: number | null;
  points_redeemed: number | null;
  amount_applied: string | null;
  amount_due: string | null;
  points_returned: number | null;
};

export type OrderListItemDto = {
  payment_method?: string | null;
  payment_status?: string | null;
  payment_method_label?: string | null;
  payment_status_label?: string | null;
  return_label?: string | null;
  return_summary?: ReturnType<typeof parseReturnAggregate>;
  country_code?: string;
  order_number: string;
  display_number: string;
  placed_at: string;
  customer_status: string;
  status_label: string;
  total: string;
  currency: string;
  currencyDetails?: CurrencyDto;
  items_count: number;
  first_item: {
    name: string;
    image_url: string | null;
  };
};

export type OrdersPageResponseDto = {
  success: true;
  data: OrderListItemDto[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
};

export type OrderDetailsDto = {
  payment_method?: string | null;
  payment_status?: string | null;
  payment_method_label?: string | null;
  payment_status_label?: string | null;
  first_order_discount?: { percent: string; amount: string } | null;
  guestReturns?: CustomerReturn[];
  return_window_ends_at?: string | null;
  id: number;
  return_label?: string | null;
  return_summary?: ReturnType<typeof parseReturnAggregate>;
  return_lines?: ReturnType<typeof parseReturnLineAggregates>;
  country_code?: string;
  order_number: string;
  loyalty?: OrderLoyaltyDto | null;
  display_number: string;
  status: string;
  customer_status: string;
  requires_verification: boolean | null;
  placed_at: string;
  items: Array<{
    id: number;
    qty_returned?: number;
    product_id: number | null;
    product_name: string;
    variant_sku: string | null;
    variant_attributes: VariantAttributes;
    quantity: number;
    unit_price: string;
    discount_amount: string | null;
    line_total: string;
  }>;
  gift: {
    is_gift: boolean;
    is_anonymous: boolean | null;
    gift_message: string | null;
    sender_name?: string | null;
    card_text?: string | null;
    hide_price?: boolean | null;
    gift_wrap?: boolean | null;
    recipient: {
      name: string | null;
      phone: string | null;
      city: { id: number; name: string } | null;
      district: string | null;
      street_details: string | null;
    } | null;
  } | null;
  shipping_address: {
    recipient_name: string;
    recipient_phone: string;
    city: { id: number; name: string } | null;
    district: string;
    street_details: string;
  };
  shipping_method: {
    id: number | null;
    code: string | null;
    name: string | null;
  } | null;
  money: {
    subtotal: string | null;
    discount_total: string | null;
    shipping_fee: string | null;
    personalization_total: string | null;
    gift_wrap_fee: string | null;
    cod_fee?: string | null;
    taxable_amount: string | null;
    vat: { rate: string | null; amount: string | null } | null;
    total: string;
    currency: string;
    currencyDetails?: CurrencyDto;
  };
  payment: {
    method: string | null;
    status: string;
    paid_at: string | null;
    method_label?: string | null;
    status_label?: string | null;
    cod_amount_to_collect?: string | null;
  };
  verification_expires_at: string | null;
  timeline: Array<{
    step: string;
    reached: boolean;
    reached_at: string | null;
  }>;
  can_cancel: boolean;
  can_reorder: boolean;
  can_request_return: boolean;
};

export type OrderDetailsResponseDto = {
  success: true;
  data: OrderDetailsDto;
};
