import "server-only";
import { hasLocale, type Locale } from "next-intl";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { getStoreRoute, routing } from "@/i18n/routing";
import { serverApi } from "@/lib/api/server-api";
import { ApiError } from "@/lib/api/api-error";
import { returnGuestFixtureHeaders } from "./return-guest-fixture";
import { parseCustomerReturn, parseReturnContext, unwrapReturn } from "../api/partial-return-dto";
import type { RequestConfig } from "@/lib/api/http-client";

export async function returnRequest<T = unknown>(locale: Locale, order: string, suffix: string, config: Omit<RequestConfig, "path"> = {}) {
  if (!hasLocale(routing.locales, locale) || !/^RF-[A-Za-z0-9-]+$/.test(order)) throw new ApiError({ status: 400, code: "INVALID_REQUEST", message: "Invalid request" });
  const token = await getAccessToken();
  const credentials = token ? { Authorization: `Bearer ${token}` } : await returnGuestFixtureHeaders(!config.method || config.method === "GET");
  if (!Object.keys(credentials).length) throw new ApiError({ status: 401, code: "UNAUTHENTICATED", message: "Authentication required" });
  const headers = new Headers(config.headers); for (const [key, value] of Object.entries(credentials)) headers.set(key, value);
  return serverApi.request<T>({ ...config, locale, path: `/orders/${encodeURIComponent(order)}/${suffix}`, headers, cache: "no-store", retry: false });
}
export async function readReturnContext(locale: Locale, order: string) {
  const data = parseReturnContext(unwrapReturn(await returnRequest(locale, order, "return-context")));
  if (data.order_number !== order || data.country_code !== getStoreRoute(locale).country) throw new Error("Return identity mismatch");
  return data;
}
export async function readCustomerReturn(locale: Locale, order: string, id: number) {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid return identity");
  const data = parseCustomerReturn(unwrapReturn(await returnRequest(locale, order, `returns/${id}`)));
  if (data.order_number !== order || data.id !== id || (data.contract_kind === "partial_returns_v1" && data.country_code !== getStoreRoute(locale).country)) throw new Error("Return identity mismatch");
  return data;
}
export function returnFailure(error: unknown) {
  const status = error instanceof ApiError ? error.status : 503;
  const code = error instanceof ApiError ? error.code ?? "SERVICE_UNAVAILABLE" : "SERVICE_UNAVAILABLE";
  // Only field addresses cross the boundary, never backend messages or bank values.
  const fields = error instanceof ApiError && error.details && typeof error.details === "object" ? Object.keys(error.details) : [];
  return { ok: false as const, code, status, fields };
}
