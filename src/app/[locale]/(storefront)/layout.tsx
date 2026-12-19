import AnnouncmentBanner from "@/components/shell/storefront/announcment-banner/AnnouncmentBanner";
import Footer from "@/components/shell/storefront/footer/Footer";
import Header from "@/components/shell/storefront/header/Header";
import MobileBottomNavigation from "@/components/shell/storefront/mobile-navigation/MobileBottomNavigation";
import QuickAccessHeader from "@/components/shell/storefront/quick-acess/QuickAccessHeader";
import { resolveCurrentLocation } from "@/features/location/server/resolve-current-location";
import { BrowsingCityProvider } from "@/features/location/components/browsing-city-provider";
import { StorefrontSyncVeil } from "@/features/location/components/storefront-sync-veil";
import { getCategoriesPage } from "@/features/categories/api/get-categories";
import { mapCategoryNavigation } from "@/features/categories/utils/category-navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getPublicSettings } from "@/features/settings/server/public-settings-boundary";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { Suspense, type ReactNode } from "react";
import { cookies, headers } from "next/headers";
import { resolveStoreContext, storeDirectoryEnabled } from "@/features/location/api/store-directory";
import { StoreLocationPicker } from "@/features/location/components/store-location-picker";
import { formatCurrencyAmount } from "@/lib/api/currency-dto";
import { getStoreRoute, mainStoreCode } from "@/i18n/routing";

type StoreFontLayoutProps = {
  children: ReactNode;
};

export default async function StoreFontLayout({
  children,
}: StoreFontLayoutProps) {
  const [t, locale] = await Promise.all([
    getTranslations("Common.headerUtility"),
    getLocale(),
  ]);
  const route = getStoreRoute(locale);
  const context = storeDirectoryEnabled ? await resolveStoreContext(locale) : null;
  const categoriesPagePromise = getCategoriesPage(locale);
  const categoriesPromise = categoriesPagePromise.then(
    (page) => mapCategoryNavigation(page.items),
    () => [],
  );
  const footerShoppingLinksPromise = categoriesPagePromise.then(
    (page) =>
      page.items.slice(0, 5).map((category) => ({
        href: `/categories/${category.slug}`,
        label: category.name,
      })),
    () => [],
  );

  const [initialCity, settings] = await Promise.all([
    resolveCurrentLocation(locale),
    getPublicSettings(locale, context?.store?.code).catch(() => null),
  ]);
  const shippingThreshold = settings?.freeShippingEnabled &&
    settings.freeShippingThreshold !== null && settings.freeShippingThreshold > 0
    ? context?.store ? formatCurrencyAmount(locale, settings.freeShippingThreshold, {
      code: settings.currency, symbol: context.store.currencySymbol, decimals: context.store.decimals,
    }) : new Intl.NumberFormat(locale, { style: "currency", currency: settings.currency }).format(settings.freeShippingThreshold)
    : null;
  const user = settings?.firstOrdersDiscountEnabled ? await getCurrentUser() : null;
  const firstOrdersOffer = user?.firstOrdersDiscount;
  const firstOrdersMessage = firstOrdersOffer?.eligible && firstOrdersOffer.remainingOrders > 0
    ? t("announcement.firstOrders", {
        percent: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(firstOrdersOffer.percent)),
        remaining: new Intl.NumberFormat(locale).format(firstOrdersOffer.remainingOrders),
      })
    : null;
  const locationCopy = {
    deliveryLabel: t("deliveryLabel"), selectCity: t("selectCity"), changeLocation: t("changeLocation"),
    dialogTitle: t("locationDialog.title"), dialogDescription: t("locationDialog.description"),
    loading: t("locationDialog.loading"), empty: t("locationDialog.empty"), close: t("locationDialog.close"),
    searchLabel: t("locationDialog.searchLabel"), searchPlaceholder: t("locationDialog.searchPlaceholder"),
    searchNoResults: t("locationDialog.searchNoResults"),
  };
  const requestHeaders = await headers();
  const canSuggest = route.country === mainStoreCode && !initialCity && requestHeaders.get("x-rafal-store-entry") === "suggested";
  const initialCountry = (canSuggest ? context?.stores.find((store) =>
    store.isMain && store.languages.includes(route.language))?.code : undefined) ?? route.country;
  const notice = requestHeaders.get("x-rafal-store-notice");
  const pickerCopy = await getTranslations("Common.storePicker");
  return (
    <BrowsingCityProvider
      key={route.country}
      serverCity={initialCity}
      copy={{
        changing: t.raw("cityTransition.changing") as string,
        syncing: t.raw("cityTransition.syncing") as string,
        failed: t.raw("cityTransition.failed") as string,
        failedWithoutCommittedCity: t.raw(
          "cityTransition.failedWithoutCommittedCity",
        ) as string,
      }}
    >
      <div className="flex min-h-screen flex-col">
      <a href="#storefront-main" className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:start-3 focus-visible:top-3 focus-visible:z-[100] focus-visible:rounded-md focus-visible:bg-gray-0 focus-visible:p-3 focus-visible:ring-2 focus-visible:ring-ring">
        {t("skipToContent")}
      </a>
      <Header categories={categoriesPromise} />
      <QuickAccessHeader
        initialCity={initialCity}
        locale={locale}
        locationCopy={locationCopy}
        locationControl={context?.store && <StoreLocationPicker key={locale} locale={locale}
          city={initialCity} stores={context.stores} copy={locationCopy} initialCountry={initialCountry} initialOpen={!initialCity && (await cookies()).get("rafal_store_preference")?.value !== locale} />}
        searchCopy={{
          label: t("searchLabel"),
          placeholder: t("searchPlaceholder"),
          clear: t("search.clear"),
          loading: t("search.loading"),
          noResults: t("search.noResults"),
          error: t("search.error"),
          retry: t("search.retry"),
          suggestions: t("search.suggestions"),
        }}
      />
      {shippingThreshold && <AnnouncmentBanner
        message={t("announcement.message", { threshold: shippingThreshold })}
        dismissLabel={t("announcement.dismiss")}
        dismissible={true}
      />}
      {firstOrdersMessage && <AnnouncmentBanner key={user!.id} message={firstOrdersMessage} dismissLabel={t("announcement.dismiss")} dismissible />}
      {/* Keep page-owned fixed purchase controls above positioned footer links. */}
      <main id="storefront-main" tabIndex={-1} className="relative isolate mt-5 flex-1 max-md:has-[[data-cart-page]]:z-10 has-[[data-product-page]]:z-10">
        {(notice === "unavailable" || notice === "paused" || notice === "foundation") &&
          <p role="status" className="mx-auto max-w-5xl px-4 py-3 type-body">{pickerCopy(notice === "unavailable" || notice === "paused" ? notice : "foundation")}</p>}
        {children}
        <StorefrontSyncVeil />
      </main>
      <Footer shoppingLinks={footerShoppingLinksPromise} settings={settings} />
      {<Suspense fallback={<MobileBottomNavigation categories={[]} />}>
        <MobileBottomNavigation categories={categoriesPromise} />
      </Suspense>}
      </div>
    </BrowsingCityProvider>
  );
}
