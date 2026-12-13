// src/lib/api/client-api.ts

import { clientEnv } from "@/config/client-env";
import { createHttpClient, type RequestConfig } from "./http-client";
import { backendRequest } from "./backend-request";
import type { Locale } from "next-intl";
import type { CountryCode } from "@/i18n/routing";
import { assertActiveCountry } from "./active-country";

export function createClientApi(lang: Locale, country?: CountryCode) {
  const transport = createHttpClient({
    baseUrl: clientEnv.apiBaseUrl,

  });
  return {
    async request<TResponse, TBody = unknown>(request: RequestConfig<TBody>) {
      if (request.path.replace(/^\/+/, "") !== "countries") await assertActiveCountry(transport, lang);
      return transport.request<TResponse, TBody>(backendRequest(lang, request, country));
    },
  };
}
