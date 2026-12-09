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
  const foundation = read && (/^(?:regions|countries(?:\/[A-Z]{2}\/cities)?)$/.test(path) || isCatalogueRead(path));
  const sharedIdentity = (read && path === "auth/me") || (request.method === "POST" &&
    /^(?:auth\/phone\/otp\/(?:request|verify)|auth\/complete-profile)$/.test(path));
  // Blog and the authenticated inbox belong to the shared platform/account.
  const sharedRead = read && /^(?:blog(?:\/[^/]+)?|notifications)$/.test(path);
  const countryOperation = (request.method === "POST" && /^(?:contact-messages|products\/\d+\/reviews|orders\/RF-[A-Za-z0-9-]+\/(?:cancel|return-request))$/.test(path)) ||
    (read && /^orders\/RF-[A-Za-z0-9-]+\/return-request$/.test(path)) ||
    (request.method === "POST" && /^orders\/RF-[A-Za-z0-9-]+\/return-access-grants$/.test(path)) ||
    /^orders\/RF-[A-Za-z0-9-]+\/(?:return-context|returns(?:\/(?:quote|\d+(?:\/cancel)?))?|return-evidence(?:\/\d+(?:\/content)?)?)$/.test(path);
  const commerce = /^(?:cart(?:\/(?:items(?:\/\d+)?|gift|coupon|merge))?|addresses(?:\/\d+)?|wishlist(?:\/(?:\d+|count))?|locations\/resolve|checkout\/(?:quote|place|payment-methods|orders\/[^/]+\/verify)|orders(?:\/(?:countries|lookup|RF-[A-Za-z0-9-]+))?)$/.test(path);
  if (country && (country !== store.country || !foundation)) throw new Error("Invalid store request context.");
  if (store.country !== mainStoreCode &&
    ((!foundation && !sharedIdentity && !((commerce || sharedRead || countryOperation) && catalogueEnabled)) || (catalogueEnabled === false && isCatalogueRead(path)))) {
    throw new ApiError({ status: 403, code: "store-feature-unavailable", message: "This feature is unavailable in the selected store." });
  }
  headers.set("Accept-Language", store.language);
  headers.set("X-Locale", store.language);
  headers.delete("X-Country-Code");
  if (country || (countryOperation && /\/(?:return-context|returns|return-evidence)/.test(path)) || ((commerce || countryOperation) && catalogueEnabled) || (read && (isCatalogueRead(path) || path === "regions") && (catalogueEnabled || store.country !== mainStoreCode))) {
    headers.set("X-Country-Code", country ?? store.country);
  }
  return { ...request, headers, ...(headers.has("X-Country-Code") && { cache: "no-store" }) };
}
