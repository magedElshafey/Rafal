import type { CurrencyDto } from "@/lib/api/currency-dto";
export type Money = {
  readonly amount: number;
  readonly currency: string;
  readonly currencyDetails?: CurrencyDto;
  readonly amountText?: string;
};
