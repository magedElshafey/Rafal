import type { CartCouponDto, CartDataDto } from "@/features/cart/api/cart-dto";
import type {
  CartCoupon,
  CartLinePersonalization,
  CartMoney,
  CartSnapshot,
} from "@/features/cart/types/cart.types";

function money(amount: string, currency: string): CartMoney {
  return { amount, currency };
}

function mapPersonalization(value: unknown | null): CartLinePersonalization | null {
  if (value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) {
    return { language: null, raw: value, text: null };
  }
  const source = value as Record<string, unknown>;
  const text = [source.text, source.personalization_text, source.normalized_text].find(
    (candidate): candidate is string => typeof candidate === "string",
  );
  return {
    language:
      typeof source.language === "string"
        ? source.language
        : typeof source.personalization_language === "string"
          ? source.personalization_language
          : null,
    raw: value,
    text: text ?? null,
  };
}

function mapCoupon(coupon: CartCouponDto | null, currency: string): CartCoupon | null {
  if (coupon === null) return null;
  if (!coupon.applied) return { code: coupon.code, applied: false, reason: coupon.reason };
  const common = {
    code: coupon.code,
    applied: true as const,
    discount: money(coupon.discount, currency),
  };
  return coupon.type === "affiliate"
    ? {
        ...common,
        type: coupon.type,
        ...(coupon.name === undefined ? {} : { name: coupon.name }),
        percent: coupon.percent,
      }
    : {
        ...common,
        ...(coupon.type === undefined ? {} : { type: coupon.type }),
        name: coupon.name,
      };
}

export function mapCartData(data: CartDataDto): CartSnapshot {
  const currency = data.totals.currency;
  return {
    city: data.city ?? null,
    lines: data.items.map((line) => ({
      id: String(line.id),
      product: {
        ...(line.product.max_order_quantity !== undefined && { maxOrderQuantity: line.product.max_order_quantity }),
        ...(line.product.max_cart_item_quantity !== undefined && { maxCartItemQuantity: line.product.max_cart_item_quantity }),
        id: String(line.product.id),
        slug: line.product.slug,
        name: line.product.name,
        image: line.product.image ? { src: line.product.image } : null,
        personalizable: line.product.personalizable,
      },
      variant: {
        id: String(line.variant.id),
        sku: line.variant.sku,
        attributes: line.variant.attributes,
      },
      personalization: mapPersonalization(line.personalization),
      quantity: line.quantity,
      stock: line.stock,
      ...(line.availability
        ? {
            availability: {
              cityId: line.availability.city_id,
              available: line.availability.available,
              inStock: line.availability.in_stock,
            },
          }
        : {}),
      unitRegularPrice: money(line.unit_regular_price, currency),
      unitPrice: money(line.unit_price, currency),
      discountActive: line.discount_active,
      personalizationFee: money(line.personalization_fee, currency),
      lineTotal: money(line.line_total, currency),
    })),
    summary: {
      lineCount: data.lines_count,
      totalQuantity: data.items_count,
      subtotal: money(data.totals.subtotal, currency),
      productDiscountTotal: money(data.totals.product_discount_total, currency),
      personalizationTotal: money(data.totals.personalization_total, currency),
      couponDiscount: money(data.totals.coupon_discount, currency),
      ...(data.totals.affiliate_discount === undefined ? {} : { affiliateDiscount: money(data.totals.affiliate_discount, currency) }),
      ...(data.totals.discount_total === undefined ? {} : { discountTotal: money(data.totals.discount_total, currency) }),
      ...(data.totals.first_order_discount === undefined ? {} : { firstOrderDiscount: data.totals.first_order_discount === null ? null : {
        percent: data.totals.first_order_discount.percent,
        amount: money(data.totals.first_order_discount.amount, currency),
        orderNumberInOffer: data.totals.first_order_discount.order_number_in_offer,
        ordersInOffer: data.totals.first_order_discount.orders_in_offer,
      } }),
      ...(data.totals.first_order_discount_amount === undefined ? {} : { firstOrderDiscountAmount: money(data.totals.first_order_discount_amount, currency) }),
      ...(data.totals.free_shipping_by_products === undefined ? {} : { freeShippingByProducts: data.totals.free_shipping_by_products }),
      ...(data.totals.taxable_amount === undefined ? {} : { taxableAmount: money(data.totals.taxable_amount, currency) }),
      ...(data.totals.amount_due === undefined ? {} : { amountDue: money(data.totals.amount_due, currency) }),
      giftWrapFee: money(data.totals.gift_wrap_fee, currency),
      shippingFee: data.totals.shipping_fee === null ? null : money(data.totals.shipping_fee, currency),
      freeShipping: {
        enabled: data.totals.free_shipping.enabled,
        threshold:
          data.totals.free_shipping.threshold === null
            ? null
            : money(data.totals.free_shipping.threshold, currency),
        qualifies: data.totals.free_shipping.qualifies,
        remaining:
          data.totals.free_shipping.remaining === null
            ? null
            : money(data.totals.free_shipping.remaining, currency),
      },
      total: money(data.totals.total, currency),
      vat: {
        rate: data.totals.vat.rate,
        includedAmount: money(data.totals.vat.included_amount, currency),
      },
    },
    coupon: mapCoupon(data.coupon, currency),
    gift: {
      isGift: data.gift.is_gift,
      isAnonymous: data.gift.is_anonymous,
      message: data.gift.card_text !== undefined ? data.gift.card_text : data.gift.gift_message,
      senderName: data.gift.is_anonymous ? null : data.gift.sender_name ?? null,
      hidePrice: data.gift.hide_price ?? true,
      giftWrap: data.gift.gift_wrap,
      recipient: data.gift.recipient
        ? {
            name: data.gift.recipient.name,
            phone: data.gift.recipient.phone,
            city: data.gift.recipient.city,
            district: data.gift.recipient.district,
            streetDetails: data.gift.recipient.street_details,
          }
        : null,
    },
  };
}
