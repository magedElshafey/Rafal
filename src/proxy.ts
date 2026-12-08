import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";

import { getStoreRoute, mainStoreCode, routing, storeRoutes, type StoreLocale } from "@/i18n/routing";
import { isCatalogueRoute } from "@/lib/catalogue-scope";

const localize = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const legacy = /^\/(ar|en)(?=\/|$)/.exec(url.pathname);
  if (legacy) {
    url.pathname = getStoreRoute(legacy[1] === "ar" ? "ar" : "en").prefix +
      url.pathname.slice(legacy[0].length);
    return NextResponse.redirect(url, 308);
  }
  if (url.pathname === "/") {
    const preference = request.cookies.get("rafal_store_preference")?.value;
    if (preference && Object.hasOwn(storeRoutes, preference)) {
      url.pathname = storeRoutes[preference as StoreLocale].prefix;
      return NextResponse.redirect(url);
    }
    // The root has no explicit country. Carry that distinction across localization.
    url.pathname = storeRoutes[routing.defaultLocale].prefix;
    url.searchParams.set("choose-store", "1");
    return NextResponse.redirect(url);
  }
  const route = Object.entries(storeRoutes).find(([, store]) =>
    url.pathname === store.prefix || url.pathname.startsWith(`${store.prefix}/`));
  if (route && route[1].country !== mainStoreCode && url.pathname !== route[1].prefix &&
    (process.env.RAFAL_MULTI_COUNTRY !== "1" || !isCatalogueRoute(url.pathname.slice(route[1].prefix.length))) &&
    (request.method === "GET" || request.method === "HEAD")) {
    url.pathname = route[1].prefix;
    url.search = "?store-notice=foundation";
    return NextResponse.redirect(url);
  }
  // Overwrite caller input. This is destination context, never auth authority.
  request.headers.set("x-rafal-request-path", request.nextUrl.pathname);
  request.headers.set("x-rafal-store-entry", request.nextUrl.searchParams.get("choose-store") === "1" ? "suggested" : "explicit");
  const notice = request.nextUrl.searchParams.get("store-notice");
  request.headers.set("x-rafal-store-notice", notice === "unavailable" || notice === "paused" || notice === "foundation" ? notice : "");
  const response = localize(request);
  const saved = request.cookies.get("rafal_store_preference")?.value;
  if (route && saved && Object.hasOwn(storeRoutes, saved) &&
    storeRoutes[saved as StoreLocale].country === route[1].country && saved !== route[0] &&
    !request.headers.has("next-router-prefetch") && request.headers.get("purpose") !== "prefetch") {
    response.cookies.set("rafal_store_preference", route[0], {
      path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 31_536_000,
    });
  }
  return response;
}

export const config = {
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
