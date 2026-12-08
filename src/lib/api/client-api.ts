// src/lib/api/client-api.ts

import { clientEnv } from "@/config/client-env";
import { createHttpClient, type RequestConfig } from "./http-client";
import { backendRequest } from "./backend-request";
import type { Locale } from "next-intl";
import type { CountryCode } from "@/i18n/routing";

export function createClientApi(lang: Locale, country?: CountryCode) {
  const transport = createHttpClient({
    baseUrl: clientEnv.apiBaseUrl,

  });
  return {
    request<TResponse, TBody = unknown>(request: RequestConfig<TBody>) {
      return transport.request<TResponse, TBody>(backendRequest(lang, request, country));
    },
  };
}
