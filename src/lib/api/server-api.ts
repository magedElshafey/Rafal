import { serverEnv } from "@/config/server-env";
import type { Locale } from "next-intl";
import { getStoreRoute, type CountryCode } from "@/i18n/routing";
import { backendRequest } from "./backend-request";
import { createHttpClient, type RequestConfig } from "./http-client";
import { ApiError } from "./api-error";
import { cache } from "react";

const transport = createHttpClient({
  baseUrl: serverEnv.apiBaseUrl,
});

const readCountries = cache((locale: Locale) => transport.request<{ success: boolean; data: unknown[] }>(
  backendRequest(locale, { path: "/countries", cache: "no-store", retry: false }),
));

const activeCountryForRequest = cache(async (locale: Locale) => {
  const country = getStoreRoute(locale).country;
  if (country === "SA" && process.env.RAFAL_MULTI_COUNTRY !== "1") return;
  const response = await readCountries(locale);
  if (!response.success || !Array.isArray(response.data) || !response.data.some(row =>
    !!row && typeof row === "object" && (row as Record<string, unknown>).code === country && Array.isArray((row as Record<string, unknown>).locales) &&
    ((row as Record<string, unknown>).locales as unknown[]).includes(getStoreRoute(locale).language))) {
    throw new ApiError({ status: 403, code: "store-unavailable", message: "The selected store is unavailable." });
  }
});

export const serverApi = {
  async request<TResponse, TBody = unknown>({ locale, country, ...request }: RequestConfig<TBody> & { locale: Locale; country?: CountryCode }) {
    const config = backendRequest(locale, request, country, process.env.RAFAL_MULTI_COUNTRY === "1");
    if (request.path.replace(/^\/+/, "") === "countries" && (!request.method || request.method === "GET")) {
      return readCountries(locale) as Promise<TResponse>;
    }
    await activeCountryForRequest(locale);
    const safeHeaders = new Headers(config.headers);
    if (process.env.NODE_ENV !== "development" || process.env.RAFAL_RETURN_GUEST_FIXTURE !== "1" ||
      serverEnv.apiBaseUrl.protocol !== "http:" || serverEnv.apiBaseUrl.hostname !== "127.0.0.1") {
      safeHeaders.delete("X-Rafal-Return-Fixture-Session");
    }
    config.headers = safeHeaders;
    if (process.env.RAFAL_MULTI_COUNTRY_MOCK === "1") {
      const headers = new Headers(config.headers);
      if (!/^Bearer rafal-local-customer-(901|902)$/.test(headers.get("Authorization") ?? "")) headers.delete("Authorization");
      if (!/^rafal-local-cart-(SA|AE)-\d+$/.test(headers.get("X-Cart-Token") ?? "")) headers.delete("X-Cart-Token");
      return transport.request<TResponse, TBody>({ ...config, headers });
    }
    return transport.request<TResponse, TBody>(config);
  },
};
