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
      if (!/^Bearer rafal-local-customer-(901|902)$/.test(headers.get("Authorization") ?? "")) headers.delete("Authorization");
      if (!/^rafal-local-cart-(SA|AE)-\d+$/.test(headers.get("X-Cart-Token") ?? "")) headers.delete("X-Cart-Token");
      return transport.request<TResponse, TBody>({ ...config, headers });
    }
    return transport.request<TResponse, TBody>(config);
  },
};
