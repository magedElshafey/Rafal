import "server-only";
import { hasLocale, type Locale } from "next-intl";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { getStoreRoute, routing } from "@/i18n/routing";
import { serverApi } from "@/lib/api/server-api";
import { ApiError } from "@/lib/api/api-error";
import { returnGuestFixtureHeaders } from "./return-guest-fixture";
import { parseCustomerReturn, parseCustomerHistory, parseReturnContext, unwrapReturn } from "../api/partial-return-dto";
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
  const lineIds = error instanceof ApiError && Array.isArray(error.fieldErrors) ? error.fieldErrors.flatMap(field => {
    if (!field || typeof field !== "object") return [];
    const id = field.order_line_id; return Number.isSafeInteger(id) && id > 0 ? [id as number] : [];
  }) : [];
  return { ok: false as const, code, status, fields, lineIds };
}

export async function readReturnHistory(locale: Locale, order: string, page = 1, focusId?: number) {
  if (!Number.isSafeInteger(page) || page < 1 || (focusId !== undefined && (!Number.isSafeInteger(focusId) || focusId < 1))) throw new Error("Invalid history query");
  const context = await readReturnContext(locale, order);
  const list = parseCustomerHistory(await returnRequest(locale, order, "returns", { query: { page, per_page: 5 } }));
  if (list.data.some(r => r.order_number !== order || r.order_id !== context.order_id || (r.contract_kind === "partial_returns_v1" && r.country_code !== context.country_code))) throw new Error("Return identity mismatch");
  const records = await Promise.all(list.data.map(r => readCustomerReturn(locale, order, r.id)));
  const focused = focusId && !records.some(r => r.id === focusId) ? await readCustomerReturn(locale, order, focusId) : null;
  for (const r of [...records, ...(focused ? [focused] : [])]) if (r.order_id !== context.order_id || (r.contract_kind === "partial_returns_v1" && r.lines.some(l => !context.lines.some(h => h.order_line_id === l.order_line_id)))) throw new Error("Historical line mismatch");
  return { context, records, focused, meta: list.meta };
}
export type ReturnHistoryData = Awaited<ReturnType<typeof readReturnHistory>>;
