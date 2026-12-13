// src/lib/api/client-api.ts

import { clientEnv } from "@/config/client-env";
import { createHttpClient, type RequestConfig } from "./http-client";
import { backendRequest } from "./backend-request";
import type { Locale } from "next-intl";
import type { CountryCode } from "@/i18n/routing";
import { assertActiveCountry } from "./active-country";

const directoryChecks = new Map<Locale, Promise<void>>();

export function createClientApi(lang: Locale, country?: CountryCode) {
  const transport = createHttpClient({
    baseUrl: clientEnv.apiBaseUrl,

  });
  return {
    async request<TResponse, TBody = unknown>(request: RequestConfig<TBody>) {
      const config = backendRequest(lang, request, country, true);
      const directoryRead = request.path.replace(/^\/+/, "") === "countries" && (!request.method || request.method === "GET");
      if (!directoryRead) {
        // Share concurrent preflights only. Later requests recheck the live directory.
        const check = directoryChecks.get(lang) ?? assertActiveCountry(transport, lang)
          .finally(() => directoryChecks.delete(lang));
        directoryChecks.set(lang, check);
        await check;
      }
      return transport.request<TResponse, TBody>(config);
    },
  };
}
