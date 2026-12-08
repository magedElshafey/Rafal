export type PublicSettings = {
  contactEmail?: string;
  contactPhone?: string;
  vatRate: number;
  freeShippingEnabled: boolean;
  freeShippingThreshold: number | null;
  giftWrapEnabled: boolean;
  giftWrapFee: number;
  maxAddressesPerUser: number;
  maxCartItemQuantity: number;
  otpResendCooldownSeconds: number;
  currency: string;
};
