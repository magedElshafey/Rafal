import "server-only";
import type { Locale } from "next-intl";

import type { PublicSettings } from "@/features/settings/types/public-settings.types";
import { serverApi } from "@/lib/api/server-api";
import { getStoreRoute, type CountryCode } from "@/i18n/routing";
import { parseCurrencyDto } from "@/lib/api/currency-dto";

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`Invalid Public Settings API payload at "${field}".`);
  return value as Record<string, unknown>;
}
function nonNegativeNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error(`Invalid Public Settings API payload at "${field}".`);
  return value;
}
function percentage(value: unknown, field: string): number {
  const parsed = nonNegativeNumber(typeof value === "string" ? Number(value) : value, field);
  if (parsed > 100) throw new Error(`Invalid Public Settings API payload at "${field}".`);
  return parsed;
}
function nullableNonNegativeNumber(
  value: unknown,
  field: string,
): number | null {
  return value === null ? null : nonNegativeNumber(typeof value === "string" ? Number(value) : value, field);
}
function positiveInteger(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) throw new Error(`Invalid Public Settings API payload at "${field}".`);
  return value;
}
function boolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new Error(`Invalid Public Settings API payload at "${field}".`);
  return value;
}
function string(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`Invalid Public Settings API payload at "${field}".`);
  return value;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function optionalHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function firstOrdersSettings(data: Record<string, unknown>): Pick<PublicSettings, "firstOrdersDiscountEnabled" | "firstOrdersDiscountPercent" | "firstOrdersDiscountCount"> {
  if (data.first_orders_discount_enabled === undefined) return {};
  try {
    const enabled = boolean(data.first_orders_discount_enabled, "data.first_orders_discount_enabled");
    if (!enabled) return { firstOrdersDiscountEnabled: false };
    return {
      firstOrdersDiscountEnabled: true,
      firstOrdersDiscountPercent: percentage(data.first_orders_discount_percent, "data.first_orders_discount_percent"),
      firstOrdersDiscountCount: positiveInteger(data.first_orders_discount_count, "data.first_orders_discount_count"),
    };
  } catch {
    console.error("[settings:first-orders-contract] Promotional metadata is invalid.");
    return {};
  }
}

export async function getPublicSettingsFromApi(locale: Locale, country?: CountryCode): Promise<PublicSettings> {
  const response = record(await serverApi.request<unknown>({ locale, country, path: "/settings/public", ...(country && { cache: "no-store" }) }), "response");
  if (boolean(response.success, "response.success") !== true) {
    throw new Error("The Public Settings API returned an unsuccessful response.");
  }
  string(response.message, "response.message");
  const data = record(response.data, "response.data");
  if (data.country !== (country ?? getStoreRoute(locale).country)) {
    throw new Error("Public settings country does not match the selected store.");
  }
  const commercialRegistrationNumber = optionalText(data.commercial_registration_number);
  const vatRegistrationNumber = optionalText(data.vat_registration_number);
  const businessCenterUrl = optionalHttpsUrl(data.business_center_url);
  const businessCenterBadgeUrl = optionalHttpsUrl(data.business_center_badge_url);
  return {
    ...(typeof data.contact_email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact_email) ? { contactEmail: data.contact_email } : {}),
    ...(typeof data.contact_phone === "string" && /^\+[1-9]\d{7,14}$/.test(data.contact_phone) ? { contactPhone: data.contact_phone } : {}),
    vatRate: nonNegativeNumber(data.vat_rate, "data.vat_rate"),
    freeShippingEnabled: boolean(data.free_shipping_enabled, "data.free_shipping_enabled"),
    freeShippingThreshold: nullableNonNegativeNumber(
      data.free_shipping_threshold,
      "data.free_shipping_threshold",
    ),
    ...firstOrdersSettings(data),
    giftWrapEnabled: boolean(data.gift_wrap_enabled, "data.gift_wrap_enabled"),
    giftWrapFee: nonNegativeNumber(typeof data.gift_wrap_fee === "string" ? Number(data.gift_wrap_fee) : data.gift_wrap_fee, "data.gift_wrap_fee"),
    ...(typeof data.return_window_days === "number" && Number.isSafeInteger(data.return_window_days) && data.return_window_days > 0 ? { returnWindowDays: data.return_window_days } : {}),
    ...(commercialRegistrationNumber ? { commercialRegistrationNumber } : {}),
    ...(vatRegistrationNumber ? { vatRegistrationNumber } : {}),
    ...(businessCenterUrl ? { businessCenterUrl } : {}),
    ...(businessCenterBadgeUrl ? { businessCenterBadgeUrl } : {}),
    maxAddressesPerUser: positiveInteger(data.max_addresses_per_user, "data.max_addresses_per_user"),
    maxCartItemQuantity: positiveInteger(data.max_cart_item_quantity, "data.max_cart_item_quantity"),
    otpResendCooldownSeconds: nonNegativeNumber(data.otp_resend_cooldown_seconds, "data.otp_resend_cooldown_seconds"),
    currency: parseCurrencyDto(data.currency, "data.currency").code,
  };
}
