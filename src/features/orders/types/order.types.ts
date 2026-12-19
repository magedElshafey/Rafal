import type { CustomerReturn } from "@/features/order-returns/api/laravel-returns";
import type { CurrencyDto } from "@/lib/api/currency-dto";
import type { parseReturnAggregate, parseReturnLineAggregates } from "@/features/order-returns/api/partial-return-dto";
import type { Language } from "@/i18n/routing";
import type { VariantAttributes } from "@/lib/variant-attributes";

export type OrderStatus =
  | "new"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";
export type OrderTimelineStage =
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";
export type OrderPaymentMethod = "mada" | "credit-card";

export type OrderTimelineEvent = {
  stage: OrderTimelineStage;
  completedAt?: string;
};

export type OrderItem = {
  id: string;
  imageUrl: string;
  name: Record<Language, string>;
  details: Record<Language, string>[];
  quantity: number;
  unitPrice: number;
};

export type OrderAddress = {
  recipientName: string;
  city: string;
  district: string;
  street: string;
  building: string;
};

export type OrderPaymentSummary = {
  method: OrderPaymentMethod;
  total: number;
  currency: "SAR";
};

export type OrderGiftSnapshot = {
  recipientName: string;
  recipientPhone?: string;
  city: string;
  district: string;
  streetDetails: string;
  giftMessage?: string;
};

export type Order = {
  id: string;
  placedAt: string;
  status: OrderStatus;
  shipmentTrackingNumber?: string;
  gift?: OrderGiftSnapshot;
  items: OrderItem[];
  timeline: OrderTimelineEvent[];
  shippingAddress: OrderAddress;
  payment: OrderPaymentSummary;
};

export type OrderListItem = Readonly<{
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  paymentMethodLabel?: string | null;
  paymentStatusLabel?: string | null;
  returnLabel?: string | null;
  returnSummary?: ReturnType<typeof parseReturnAggregate>;
  countryCode?: string;
  orderNumber: string;
  displayNumber: string;
  placedAt: string;
  customerStatus: string;
  statusLabel: string;
  total: string;
  currency: string;
  currencyDetails?: CurrencyDto;
  itemsCount: number;
  firstItem: Readonly<{
    name: string;
    imageUrl: string | null;
  }>;
}>;

export type OrdersPage = Readonly<{
  orders: readonly OrderListItem[];
  pagination: Readonly<{
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
  }>;
}>;

export type OrderDetails = Readonly<{
  firstOrderDiscount?: Readonly<{ percent: string; amount: string }> | null;
  guestReturns?: CustomerReturn[];
  returnWindowEndsAt?: string | null;
  returnLabel?: string | null;
  returnSummary?: ReturnType<typeof parseReturnAggregate>;
  returnLines?: ReturnType<typeof parseReturnLineAggregates>;
  countryCode?: string;
  loyalty?: Readonly<{
    pointsEarned: number | null;
    earnedStatus: string | null;
    availableOn: string | null;
    returnWindowDays: number | null;
    pointsRedeemed: number | null;
    amountApplied: string | null;
    amountDue: string | null;
    pointsReturned: number | null;
  }> | null;
  id: number;
  orderNumber: string;
  displayNumber: string;
  status: string;
  customerStatus: string;
  requiresVerification: boolean | null;
  placedAt: string;
  items: readonly Readonly<{
    qtyReturned?: number;
    orderItemId: string;
    productId: string | null;
    productName: string;
    variantSku: string | null;
    variantAttributes: VariantAttributes;
    quantity: number;
    unitPrice: string;
    discountAmount: string | null;
    lineTotal: string;
  }>[];
  gift: Readonly<{
    isGift: boolean;
    isAnonymous: boolean | null;
    giftMessage: string | null;
    senderName?: string | null;
    hidePrice?: boolean | null;
    giftWrap?: boolean | null;
    recipient: Readonly<{
      name: string | null;
      phone: string | null;
      city: Readonly<{ id: number; name: string }> | null;
      district: string | null;
      streetDetails: string | null;
    }> | null;
  }> | null;
  shippingAddress: Readonly<{
    recipientName: string;
    recipientPhone: string;
    city: Readonly<{ id: number; name: string }> | null;
    district: string;
    streetDetails: string;
  }>;
  shippingMethod: Readonly<{
    id: number | null;
    code: string | null;
    name: string | null;
  }> | null;
  money: Readonly<{
    subtotal: string | null;
    discountTotal: string | null;
    shippingFee: string | null;
    personalizationTotal: string | null;
    giftWrapFee: string | null;
    codFee?: string | null;
    taxableAmount: string | null;
    vat: Readonly<{ rate: string | null; amount: string | null }> | null;
    total: string;
    currency: string;
    currencyDetails?: CurrencyDto;
  }>;
  payment: Readonly<{
    method: string | null;
    status: string;
    paidAt: string | null;
    methodLabel?: string | null;
    statusLabel?: string | null;
    codAmountToCollect?: string | null;
  }>;
  verificationExpiresAt: string | null;
  timeline: readonly Readonly<{
    step: string;
    reached: boolean;
    reachedAt: string | null;
  }>[];
  capabilities: Readonly<{
    canCancel: boolean;
    canReorder: boolean;
    canRequestReturn: boolean;
  }>;
}>;

export const orderFilterValues = [
  "all",
  "in-progress",
  "completed",
  "cancelled",
  "returned",
] as const;
export type OrderFilter = (typeof orderFilterValues)[number];
