import { getLocale } from "next-intl/server";
import { Suspense } from "react";

import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { CategoriesCarouselSkeleton } from "@/features/categories/components/categories-carousel-skeleton";
import { HomeCategories } from "@/features/categories/components/home-categories";
import { getHomeData } from "@/features/home/api/get-home-data";
import { BestSellersSection } from "@/features/home/components/best-sellers-section";
import { GiftsPromoBanner } from "@/features/home/components/gifts-promo-banner";
import { HeroCarouselSkeleton } from "@/features/home/components/hero-carousel-skeleton";
import { HomeHero } from "@/features/home/components/home-hero";
import { HomeLocationNotice } from "@/features/home/components/home-location-notice";
import { LatestProductsSection } from "@/features/home/components/latest-products-section";
import { LoyaltyPromoBanner } from "@/features/home/components/loyalty-promo-banner";
import { MensPromoBanner } from "@/features/home/components/mens-promo-banner";
import { ProductCollectionSection } from "@/features/home/components/product-collection-section";
import { ShopByDepartmentSection } from "@/features/home/components/shop-by-department-section";
import { TestimonialsSection } from "@/features/home/components/testimonials-section";
import { WhyRafalSection } from "@/features/home/components/why-rafal-section";
import { resolveCurrentLocation } from "@/features/location/server/resolve-current-location";
import { resolveStoreContext, storeDirectoryEnabled, unavailableStoreDestination } from "@/features/location/api/store-directory";
import { getStoreLocale, getStoreRoute, mainStoreCode } from "@/i18n/routing";
import { getLocalizedAlternates } from "@/lib/seo/alternates";
import { notFound, redirect } from "next/navigation";

export async function generateMetadata() {
  const locale = await getLocale();
  if (!storeDirectoryEnabled) return { alternates: getLocalizedAlternates(locale, "/") };
  const { store, stores } = await resolveStoreContext(locale);
  if (!store) return { robots: { index: false, follow: false } };
  const available = stores.flatMap((item) => item.languages.flatMap((language) => {
    const variant = getStoreLocale(item.code, language);
    return variant ? [variant] : [];
  }));
  return { alternates: getLocalizedAlternates(locale, "/", available) };
}

const HomePage = async () => {
  const locale = await getLocale();
  const route = getStoreRoute(locale);
  const context = storeDirectoryEnabled ? await resolveStoreContext(locale) : null;
  if (context && !context.store) {
    const destination = await unavailableStoreDestination(locale, context.stores);
    if (!destination) notFound();
    redirect(destination);
  }
  const userPromise = route.country === mainStoreCode ? getCurrentUser() : Promise.resolve(null);
  const city = await resolveCurrentLocation(locale);
  const [home, user] = await Promise.all([
    getHomeData(city?.id ?? null, locale, context?.store?.code, context?.store?.currency),
    userPromise,
  ]);
  const accountId = user?.id ?? null;

  return (
    <div className="main-content-spacing section-spacing">
      <Suspense fallback={<HeroCarouselSkeleton />}>
        <HomeHero banners={home.banners.hero} />
      </Suspense>
      <Suspense fallback={<CategoriesCarouselSkeleton />}>
        <HomeCategories categories={home.categories} />
      </Suspense>
      {home.location.city === null ? <HomeLocationNotice /> : null}
      <BestSellersSection accountId={accountId} products={home.bestSellers} />
      <ProductCollectionSection
        accountId={accountId}
        kind="featured"
        products={home.featured}
      />
      <MensPromoBanner banners={home.banners.men} />
      <LatestProductsSection
        key={`${city?.id ?? "unresolved"}:${home.location.warehouseId ?? "unresolved"}`}
        accountId={accountId}
        categories={home.categories}
        products={home.newArrivals}
      />
      <ProductCollectionSection
        accountId={accountId}
        kind="onDiscount"
        products={home.onDiscount}
      />
      <ProductCollectionSection
        accountId={accountId}
        kind="personalizable"
        products={home.personalizable}
      />
      <GiftsPromoBanner banners={home.banners.gifts} />
      <WhyRafalSection items={home.whyRafal} />
      <TestimonialsSection testimonials={home.testimonials} />
      <ShopByDepartmentSection categories={home.categories} />
      {route.country === mainStoreCode && <LoyaltyPromoBanner banners={home.banners.loyalty} />}
    </div>
  );
};

export default HomePage;
