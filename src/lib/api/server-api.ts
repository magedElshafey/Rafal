import { serverEnv } from "@/config/server-env";
import type { Locale } from "next-intl";
import type { CountryCode } from "@/i18n/routing";
import { backendRequest } from "./backend-request";
import { createHttpClient, type RequestConfig } from "./http-client";

const transport = createHttpClient({
  baseUrl: serverEnv.apiBaseUrl,
});

export const serverApi = {
  request<TResponse, TBody = unknown>({ locale, country, ...request }: RequestConfig<TBody> & { locale: Locale; country?: CountryCode }) {
    const config = backendRequest(locale, request, country, process.env.RAFAL_MULTI_COUNTRY === "1");
    if (process.env.RAFAL_MULTI_COUNTRY_MOCK === "1") {
      const headers = new Headers(config.headers);
      headers.delete("Authorization");
      headers.delete("X-Cart-Token");
      return transport.request<TResponse, TBody>({ ...config, headers });
    }
    return transport.request<TResponse, TBody>(config);
  },
};
