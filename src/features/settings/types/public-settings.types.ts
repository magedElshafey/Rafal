export type PublicSettings = {
  contactEmail?: string;
  contactPhone?: string;
  vatRate: number;
  freeShippingEnabled: boolean;
  freeShippingThreshold: number | null;
  firstOrdersDiscountEnabled?: boolean;
  firstOrdersDiscountPercent?: number;
  firstOrdersDiscountCount?: number;
  giftWrapEnabled: boolean;
  giftWrapFee: number;
  maxAddressesPerUser: number;
  maxCartItemQuantity: number;
  otpResendCooldownSeconds: number;
  currency: string;
};
