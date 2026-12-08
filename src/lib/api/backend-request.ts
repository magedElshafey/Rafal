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
  const foundation = read && (/^countries(?:\/[A-Z]{2}\/cities)?$/.test(path) || isCatalogueRead(path));
  const sharedIdentity = read && path === "auth/me";
  if (country && (country !== store.country || !foundation)) throw new Error("Invalid store request context.");
  if (store.country !== mainStoreCode &&
    ((!foundation && !sharedIdentity) || (catalogueEnabled === false && isCatalogueRead(path)))) {
    throw new ApiError({ status: 403, code: "store-feature-unavailable", message: "This feature is unavailable in the selected store." });
  }
  headers.set("Accept-Language", store.language);
  headers.set("X-Locale", store.language);
  headers.delete("X-Country-Code");
  if (country || (read && isCatalogueRead(path) && (catalogueEnabled || store.country !== mainStoreCode))) {
    headers.set("X-Country-Code", country ?? store.country);
  }
  return { ...request, headers, ...(headers.has("X-Country-Code") && { cache: "no-store" }) };
}
