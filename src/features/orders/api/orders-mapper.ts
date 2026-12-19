import type {
  OrderDetailsResponseDto,
  OrdersPageResponseDto,
} from "@/features/orders/api/orders-dto";
import type {
  OrderDetails,
  OrdersPage,
} from "@/features/orders/types/order.types";

export function mapOrdersPage(response: OrdersPageResponseDto): OrdersPage {
  return {
    orders: response.data.map((order) => ({
      ...(order.payment_method === undefined ? {} : { paymentMethod: order.payment_method }),
      ...(order.payment_status === undefined ? {} : { paymentStatus: order.payment_status }),
      ...(order.payment_method_label === undefined ? {} : { paymentMethodLabel: order.payment_method_label }),
      ...(order.payment_status_label === undefined ? {} : { paymentStatusLabel: order.payment_status_label }),
      ...(order.country_code ? { countryCode: order.country_code } : {}),
      returnLabel: order.return_label,
      ...(order.return_summary ? { returnSummary: order.return_summary } : {}),
      orderNumber: order.order_number,
      displayNumber: order.display_number,
      placedAt: order.placed_at,
      customerStatus: order.customer_status,
      statusLabel: order.status_label,
      total: order.total,
      currency: order.currency,
      currencyDetails: order.currencyDetails,
      itemsCount: order.items_count,
      firstItem: {
        name: order.first_item.name,
        imageUrl: order.first_item.image_url,
      },
    })),
    pagination: {
      currentPage: response.meta.current_page,
      lastPage: response.meta.last_page,
      perPage: response.meta.per_page,
      total: response.meta.total,
    },
  };
}

export function mapOrderDetails(
  response: OrderDetailsResponseDto,
): OrderDetails {
  const order = response.data;
  return {
    ...(order.first_order_discount === undefined ? {} : { firstOrderDiscount: order.first_order_discount === null ? null : {
      percent: order.first_order_discount.percent, amount: order.first_order_discount.amount,
    } }),
    id: order.id,
    returnWindowEndsAt: order.return_window_ends_at,
    guestReturns: order.guestReturns,
    ...(order.return_lines ? { returnLines: order.return_lines } : {}),
    loyalty: order.loyalty ? {
      pointsEarned: order.loyalty.points_earned,
      earnedStatus: order.loyalty.earned_status,
      availableOn: order.loyalty.available_on,
      returnWindowDays: order.loyalty.return_window_days,
      pointsRedeemed: order.loyalty.points_redeemed,
      amountApplied: order.loyalty.amount_applied,
      amountDue: order.loyalty.amount_due,
      pointsReturned: order.loyalty.points_returned,
    } : null,
    ...(order.country_code ? { countryCode: order.country_code } : {}),
    returnLabel: order.return_label,
    ...(order.return_summary ? { returnSummary: order.return_summary } : {}),
    orderNumber: order.order_number,
    displayNumber: order.display_number,
    status: order.status,
    customerStatus: order.customer_status,
    requiresVerification: order.requires_verification,
    placedAt: order.placed_at,
    items: order.items.map((item) => ({
      qtyReturned: item.qty_returned,
      orderItemId: String(item.id),
      productId:
        item.product_id === null ? null : String(item.product_id),
      productName: item.product_name,
      variantSku: item.variant_sku,
      variantAttributes: item.variant_attributes,
      quantity: item.quantity,
      unitPrice: item.unit_price,
      discountAmount: item.discount_amount,
      lineTotal: item.line_total,
    })),
    gift: order.gift
      ? {
          isGift: order.gift.is_gift,
          isAnonymous: order.gift.is_anonymous,
          giftMessage: order.gift.gift_message,
          ...(order.gift.sender_name === undefined ? {} : { senderName: order.gift.is_anonymous ? null : order.gift.sender_name }),
          ...(order.gift.hide_price === undefined ? {} : { hidePrice: order.gift.hide_price }),
          ...(order.gift.gift_wrap === undefined ? {} : { giftWrap: order.gift.gift_wrap }),
          ...(order.gift.card_text === undefined ? {} : { giftMessage: order.gift.card_text }),
          recipient: order.gift.recipient
            ? {
                name: order.gift.recipient.name,
                phone: order.gift.recipient.phone,
                city: order.gift.recipient.city
                  ? { ...order.gift.recipient.city }
                  : null,
                district: order.gift.recipient.district,
                streetDetails: order.gift.recipient.street_details,
              }
            : null,
        }
      : null,
    shippingAddress: {
      recipientName: order.shipping_address.recipient_name,
      recipientPhone: order.shipping_address.recipient_phone,
      city: order.shipping_address.city
        ? { ...order.shipping_address.city }
        : null,
      district: order.shipping_address.district,
      streetDetails: order.shipping_address.street_details,
    },
    shippingMethod: order.shipping_method
      ? {
          id: order.shipping_method.id,
          code: order.shipping_method.code,
          name: order.shipping_method.name,
        }
      : null,
    money: {
      subtotal: order.money.subtotal,
      discountTotal: order.money.discount_total,
      shippingFee: order.money.shipping_fee,
      personalizationTotal: order.money.personalization_total,
      giftWrapFee: order.money.gift_wrap_fee,
      ...(order.money.cod_fee === undefined ? {} : { codFee: order.money.cod_fee }),
      taxableAmount: order.money.taxable_amount,
      vat: order.money.vat ? { ...order.money.vat } : null,
      total: order.money.total,
      currency: order.money.currency,
      currencyDetails: order.money.currencyDetails,
    },
    payment: {
      method: order.payment_method ?? order.payment.method,
      status: order.payment_status ?? order.payment.status,
      paidAt: order.payment.paid_at,
      ...(order.payment.method_label === undefined && order.payment_method_label === undefined ? {} : { methodLabel: order.payment.method_label ?? order.payment_method_label ?? null }),
      ...(order.payment.status_label === undefined && order.payment_status_label === undefined ? {} : { statusLabel: order.payment.status_label ?? order.payment_status_label ?? null }),
      ...(order.payment.cod_amount_to_collect === undefined ? {} : { codAmountToCollect: order.payment.cod_amount_to_collect }),
    },
    verificationExpiresAt: order.verification_expires_at,
    timeline: order.timeline.map((step) => ({
      step: step.step,
      reached: step.reached,
      reachedAt: step.reached_at,
    })),
    capabilities: {
      canCancel: order.can_cancel,
      canReorder: order.can_reorder,
      canRequestReturn: order.can_request_return,
    },
  };
}
