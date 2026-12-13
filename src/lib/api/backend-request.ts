import type { Locale } from "next-intl";
import { getStoreRoute, mainStoreCode, type CountryCode } from "@/i18n/routing";
import { ApiError } from "./api-error";
import type { RequestConfig } from "./http-client";
import { isCatalogueRead } from "@/lib/catalogue-scope";

// Used only by backend adapters, never by internal Next.js or third-party clients.
export function backendRequest<TBody>(
  locale: Locale,
  request: RequestConfig<TBody>,
  country?: CountryCode,
  catalogueEnabled?: boolean,
): RequestConfig<TBody> {
  const store = getStoreRoute(locale);
  if (!store) throw new Error("Unsupported API locale.");
  // Backend adapters accept endpoint paths, not arbitrary external destinations.
  if (
    request.path !== request.path.trim() ||
    /^[a-z][a-z\d+.-]*:/i.test(request.path.replace(/^\/+/, "")) ||
    request.path.startsWith("//") || request.path.includes("\\")
  ) {
    throw new Error("Backend requests require a relative endpoint path.");
  }
  const headers = new Headers(request.headers);
  const path = request.path.replace(/^\/+/, "");
  const read = !request.method || request.method === "GET";
  const foundation = read && (/^(?:regions(?:\/\d+\/cities)?|countries)$/.test(path) || isCatalogueRead(path));
  const sharedIdentity = (read && path === "auth/me") || (request.method === "POST" &&
    /^(?:auth\/phone\/otp\/(?:request|verify)|auth\/complete-profile)$/.test(path));
  if (country && country !== store.country) throw new Error("Invalid store request context.");
  if (store.country !== mainStoreCode && !catalogueEnabled && !foundation && !sharedIdentity) {
    throw new ApiError({ status: 403, code: "store-feature-unavailable", message: "This feature is unavailable in the selected store." });
  }
  headers.set("Accept-Language", store.language);
  headers.set("X-Locale", store.language);
  headers.delete("X-Country-Code");
  headers.set("X-Country", store.country);
  return { ...request, headers, cache: "no-store" };
}
