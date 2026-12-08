import AnnouncmentBanner from "@/components/shell/storefront/announcment-banner/AnnouncmentBanner";
import { requireProfileCompletion } from "@/features/auth/server/profile-completion-gate";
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
import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { resolveStoreContext, storeDirectoryEnabled } from "@/features/location/api/store-directory";
import { StoreLocationPicker } from "@/features/location/components/store-location-picker";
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
  const foundationOnly = route.country !== mainStoreCode;
  if (!foundationOnly) await requireProfileCompletion(locale);
  const context = storeDirectoryEnabled ? await resolveStoreContext(locale) : null;
  const categoriesPagePromise = foundationOnly ? Promise.resolve({ items: [] }) : getCategoriesPage(locale);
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
    ? new Intl.NumberFormat(locale, { style: "currency", currency: settings.currency }).format(settings.freeShippingThreshold)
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
  const detected = canSuggest && process.env.NODE_ENV === "development" && process.env.RAFAL_MULTI_COUNTRY_MOCK === "1"
    ? context?.stores.find((store) => store.code === process.env.RAFAL_MOCK_IP_COUNTRY && store.languages.includes(route.language))
    : undefined;
  const initialCountry = detected?.code ?? (canSuggest ? context?.stores.find((store) =>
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
      {!foundationOnly && <Header categories={categoriesPromise} />}
      <QuickAccessHeader
        initialCity={initialCity}
        locale={locale}
        locationCopy={locationCopy}
        hideSearch={foundationOnly || process.env.RAFAL_MULTI_COUNTRY_MOCK === "1"}
        locationControl={context?.store && <StoreLocationPicker key={locale} locale={locale}
          city={initialCity} stores={context.stores} copy={locationCopy} initialCountry={initialCountry} suggested={!!detected} />}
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
      {/* Keep page-owned fixed purchase controls above positioned footer links. */}
      <main className="relative isolate mt-5 flex-1 max-md:has-[[data-cart-page]]:z-10 has-[[data-product-page]]:z-10">
        {(notice === "unavailable" || notice === "paused" || notice === "foundation" || foundationOnly) &&
          <p role="status" className="mx-auto max-w-5xl px-4 py-3 type-body">{pickerCopy(notice === "unavailable" || notice === "paused" ? notice : "foundation")}</p>}
        {children}
        <StorefrontSyncVeil />
      </main>
      {!foundationOnly && <Footer shoppingLinks={footerShoppingLinksPromise} />}
      {!foundationOnly && <Suspense fallback={<MobileBottomNavigation categories={[]} />}>
        <MobileBottomNavigation categories={categoriesPromise} />
      </Suspense>}
      </div>
    </BrowsingCityProvider>
  );
}
