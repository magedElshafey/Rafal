import "server-only";
import { hasLocale, type Locale } from "next-intl";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { routing } from "@/i18n/routing";
import { serverApi } from "@/lib/api/server-api";
import { ApiError } from "@/lib/api/api-error";
import type { RequestConfig } from "@/lib/api/http-client";
import { returnRows, type Eligibility } from "../api/laravel-returns";

export function returnsPath(order: string) {
  if (!/^RF-[A-Za-z0-9-]+$/.test(order))
    throw new ApiError({ status: 400, message: "Invalid order" });
  return `/orders/${encodeURIComponent(order)}/returns`;
}
export async function customerRequest<T>(
  locale: Locale,
  path: string,
  options: Omit<RequestConfig, "path" | "headers"> = {},
) {
  const token = await getAccessToken();
  if (!token || !hasLocale(routing.locales, locale))
    throw new ApiError({ status: 401, message: "Authentication required" });
  return serverApi.request<T>({
    ...options,
    path,
    locale,
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    retry: false,
  });
}
export async function readReturnContext(locale: Locale, order: string) {
  const result = await customerRequest<{ success: boolean; data: Eligibility }>(
    locale,
    returnsPath(order) + "/eligibility",
  );
  if (
    !result.success ||
    typeof result.data?.can_request !== "boolean" ||
    !Array.isArray(result.data.lines)
  )
    throw new Error("Invalid eligibility");
  return result.data;
}
export async function readReturnHistory(locale: Locale, order: string) {
  const result = await customerRequest<{ success: boolean; data: unknown }>(
    locale,
    returnsPath(order),
  );
  if (!result.success) throw new Error("Return history unavailable");
  return returnRows(result.data, order);
}
export type ReturnHistoryData = Awaited<ReturnType<typeof readReturnHistory>>;
export async function readAccountReturns(
  locale: Locale,
  filter: "all" | "open" | "closed",
  page: number,
) {
  const result = await customerRequest<{
    success: boolean;
    data: unknown;
    meta?: { current_page?: number; last_page?: number } | null;
  }>(locale, "/returns", { query: { filter, page, per_page: 20 } });
  if (!result.success) throw new Error("Return history unavailable");
  const current = result.meta?.current_page;
  const last = result.meta?.last_page;
  const meta =
    typeof current === "number" && Number.isSafeInteger(current) && current > 0 &&
    typeof last === "number" && Number.isSafeInteger(last) && last >= current
      ? { current_page: current, last_page: last }
      : null;
  return { items: returnRows(result.data), meta };
}
export function failureStatus(error: unknown) {
  return error instanceof ApiError ? error.status || 503 : 503;
}
export function validationFields(error: unknown) {
  if (
    !(error instanceof ApiError) ||
    !error.details ||
    typeof error.details !== "object"
  )
    return [];
  return Object.keys(error.details).filter((key) =>
    /^lines\.\d+\.(quantity|reason|order_item_id|notes|photos)(\.\d+)?$/.test(
      key,
    ),
  );
}
