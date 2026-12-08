import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { WishlistHeart } from "@/features/wishlist/components/wishlist-heart";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { StorefrontLocationController } from "@/components/shell/storefront/quick-acess/StorefrontLocationController";
import { serverEnv } from "@/config/server-env";
import { resolveLocationByCityId } from "@/features/location/api/location-api.server";
import { resolveCurrentLocation } from "@/features/location/server/resolve-current-location";
import { getCanonicalBackendCityId } from "@/features/location/types";
import { ProductBnplInformation } from "@/features/products/components/product-details/product-bnpl-information";
import { ProductDescription } from "@/features/products/components/product-details/product-description";
import { ProductPurchaseExperience } from "@/features/products/components/product-details/product-purchase-experience";
import { ProductShareActions } from "@/features/products/components/product-details/product-share-actions";
import { getResolvedVariantAvailability } from "@/features/products/server/product-availability-boundary";
import { getProductDetailsBySlug } from "@/features/products/server/product-boundary";
import {
  analyzeProductConfiguration,
  assertProductConfiguration,
  reportProductConfigurationIssues,
} from "@/features/products/utils/assert-product-configuration";
import {
  createProductStructuredData,
  serializeStructuredData,
} from "@/features/products/utils/create-product-structured-data";
import { ProductReviewsSection } from "@/features/reviews/components/product-reviews-section";
import { ProductReviewsSkeleton } from "@/features/reviews/components/product-reviews-skeleton";
import { ProductRecommendationsSection } from "@/features/products/components/recommendations/product-recommendations-section";
import { RecommendationRowSkeleton } from "@/features/products/components/recommendations/recommendation-row";
import { getLocalizedAlternates } from "@/lib/seo/alternates";
import { getStoreLocale, getStoreRoute, mainStoreCode } from "@/i18n/routing";
import { resolveStoreContext, storeDirectoryEnabled } from "@/features/location/api/store-directory";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { InfoIcon } from "@/components/ui/icons";
import type { VariantAvailabilityById } from "@/features/products/types/product-availability.types";
import { sanitizeHtmlToText } from "@/lib/security/sanitize-html";

type ProductPageProps = {
  params: Promise<{ slug: string }>;
};

const SHARE_DESCRIPTION_MAX_LENGTH = 140;

function createShareDescription(html: string): string {
  const plainText = sanitizeHtmlToText(html, "product-rich-text")
    .replace(/\s+/g, " ")
    .trim();
  if (plainText.length <= SHARE_DESCRIPTION_MAX_LENGTH) return plainText;

  const candidate = plainText.slice(0, SHARE_DESCRIPTION_MAX_LENGTH + 1);
  const lastWordBoundary = candidate.lastIndexOf(" ");
  const excerpt = candidate
    .slice(
      0,
      lastWordBoundary > SHARE_DESCRIPTION_MAX_LENGTH / 2
        ? lastWordBoundary
        : SHARE_DESCRIPTION_MAX_LENGTH,
    )
    .trimEnd();

  return `${excerpt}…`;
}

async function getProductPageData(slug: string, locale: Locale) {
  const city = await resolveCurrentLocation(locale);
  const cityId = getCanonicalBackendCityId(city) ?? undefined;
  const [product, resolvedLocation] = await Promise.all([
    getProductDetailsBySlug(slug, locale, cityId),
    cityId === undefined
      || storeDirectoryEnabled ? Promise.resolve(null) : resolveLocationByCityId(cityId, locale),
  ]);

  return { city, cityId, product, resolvedLocation };
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([params, getLocale()]);
  const { product } = await getProductPageData(slug, locale);

  if (!product) return {};
  if ("unavailable" in product) return { robots: { index: false, follow: false } };

  const pathname = `/products/${product.slug}`;
  const liveStores = storeDirectoryEnabled ? (await resolveStoreContext(locale)).stores : null;
  const available = liveStores && product.availableCountries
    ? liveStores.filter(({ code }) => product.availableCountries?.includes(code)).flatMap(({ code, languages }) =>
      languages.flatMap((language) => getStoreLocale(code, language) ?? []))
    : undefined;
  const canonicalUrl = new URL(`${getStoreRoute(locale).prefix}${pathname}`, serverEnv.siteUrl);
  const description = sanitizeHtmlToText(
    product.description.html,
    "product-rich-text",
  );
  const primaryImage = product.images[0];
  const socialImage = primaryImage
    ? {
        url: new URL(primaryImage.src, serverEnv.siteUrl).toString(),
        alt: primaryImage.alt,
      }
    : null;

  return {
    title: product.name,
    ...(description ? { description } : {}),
    alternates: getLocalizedAlternates(locale, pathname, available),
    openGraph: {
      title: product.name,
      ...(description ? { description } : {}),
      type: "website",
      url: canonicalUrl,
      locale,
      ...(socialImage ? { images: [socialImage] } : {}),
    },
    twitter: {
      card: socialImage ? "summary_large_image" : "summary",
      title: product.name,
      ...(description ? { description } : {}),
      ...(socialImage ? { images: [socialImage.url] } : {}),
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const [{ slug }, locale] = await Promise.all([params, getLocale()]);
  const catalogueOnly = getStoreRoute(locale).country !== mainStoreCode;
  const [
    { city, cityId, product, resolvedLocation },
    t,
    locationT,
    user,
  ] =
    await Promise.all([
      getProductPageData(slug, locale),
      getTranslations({
        locale,
        namespace: "Common.productDetails",
      }),
      getTranslations({
        locale,
        namespace: "Common.headerUtility",
      }),
      catalogueOnly ? null : getCurrentUser(),
    ]);
  if (!product) notFound();
  if ("unavailable" in product) {
    if (product.inCountry) {
      const context = await resolveStoreContext(locale);
      const country = context.store?.name[context.language] ?? context.country;
      return <Container className="main-content-spacing space-y-12">
        <Breadcrumbs label={t("breadcrumbs.label")} items={[
          { label: t("breadcrumbs.home"), href: "/" }, { label: t("countryCatalogue.product") },
        ]} />
        <section className="flex flex-col items-center gap-4 py-12 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-gold-50"><InfoIcon size={24} /></span>
          <h1 className="text-h3">{t("countryCatalogue.unavailable", { country })}</h1>
          <p className="type-body text-gray-600">{t("countryCatalogue.browseDescription", { country })}</p>
          <Link href="/products" className={buttonVariants()}>{t("countryCatalogue.browse", { country })}</Link>
        </section>
        <ProductRecommendationsSection slug={slug} productId="" locale={locale} cityId={cityId}
          accountId={null} title={t("countryCatalogue.similar", { country })} />
      </Container>;
    }
    return (
      <Container className="main-content-spacing">
        <div role="alert" className="flex flex-col items-center rounded-lg border border-gray-200 bg-gray-50 p-6 text-center sm:p-8">
          <h1 className="text-h3 font-bold text-gray-1000">{t("route.errorTitle")}</h1>
          <p className="mt-2 max-w-xl type-body text-gray-600">{t("route.errorDescription")}</p>
        </div>
      </Container>
    );
  }

  assertProductConfiguration(product);
  const configuration = analyzeProductConfiguration(product);
  reportProductConfigurationIssues(
    product,
    configuration,
  );
  const availabilityByVariantId: VariantAvailabilityById = product.countryCode
    ? Object.fromEntries(product.variants.map((variant) => [variant.id, variant.inStock
      ? { status: "available", maxOrderQuantity: product.maxCartItemQuantity ?? 1 }
      : { status: "unavailable_at_location" }]))
    : resolvedLocation?.inCoverage && resolvedLocation.warehouseId !== null
      ? await getResolvedVariantAvailability({
          configuration,
          maxOrderQuantity: product.maxCartItemQuantity,
          variants: product.variants,
          warehouseId: resolvedLocation.warehouseId,
        })
      : Object.fromEntries(
          product.variants.map((variant) => [
            variant.id,
            {
              status: resolvedLocation
                ? ("unavailable_at_location" as const)
                : ("purchase_unavailable" as const),
            },
          ]),
        );
  const purchaseProduct = {
    id: product.id,
    isWishlisted: product.isWishlisted,
    images: product.images,
    name: product.name,
    options: product.options,
    personalization: product.personalization,
    ratingSummary: product.ratingSummary,
    socialProof: product.socialProof,
    variants: product.variants,
  };
  const renderedAt = new Date().getTime();
  const canonicalProductUrl = new URL(
    `${getStoreRoute(locale).prefix}/products/${product.slug}`,
    serverEnv.siteUrl,
  ).toString();
  const shareDescription = createShareDescription(product.description.html);
  const productStructuredData = createProductStructuredData(
    product,
    canonicalProductUrl,
    serverEnv.siteUrl,
    !catalogueOnly,
  );
  return (
    <Container data-product-page className="main-content-spacing lg:px-15">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeStructuredData(productStructuredData),
        }}
      />

      <Breadcrumbs
        label={t("breadcrumbs.label")}
        items={[
          { label: t("breadcrumbs.home"), href: "/" },
          ...(product.category ? [{
            label: product.category.name,
            href: `/categories/${product.category.slug}`,
          }] : []),
          { label: product.name },
        ]}
      />

      <ProductPurchaseExperience
        key={`${locale}:${product.id}:${cityId ?? "no-city"}`}
        purchaseRestriction={catalogueOnly ? t("countryCatalogue.purchaseRestriction") : undefined}
        availabilityByVariantId={availabilityByVariantId}
        bnplInformation={!catalogueOnly &&
          <ProductBnplInformation
            informationLabel={t("bnpl.informationLabel")}
            message={t("bnpl.message")}
            tabbyLabel={t("bnpl.tabbyLabel")}
            tamaraLabel={t("bnpl.tamaraLabel")}
          />
        }
        locale={locale}
        locationAction={
          resolvedLocation?.inCoverage === false && city ? (
            <StorefrontLocationController
              copy={{
                deliveryLabel: locationT("deliveryLabel"),
                selectCity: locationT("selectCity"),
                changeLocation: locationT("changeLocation"),
                dialogTitle: locationT("locationDialog.title"),
                dialogDescription: locationT("locationDialog.description"),
                loading: locationT("locationDialog.loading"),
                empty: locationT("locationDialog.empty"),
                close: locationT("locationDialog.close"),
                searchLabel: locationT("locationDialog.searchLabel"),
                searchPlaceholder: locationT("locationDialog.searchPlaceholder"),
                searchNoResults: locationT("locationDialog.searchNoResults"),
              }}
              locale={locale}
            />
          ) : null
        }
        locationInCoverage={resolvedLocation?.inCoverage ?? null}
        locationName={resolvedLocation?.city.name ?? city?.name ?? null}
        product={purchaseProduct}
        renderedAt={renderedAt}
        shareActions={
          <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
            {!catalogueOnly && <WishlistHeart
              accountId={user?.id ?? null}
              productId={product.id}
              isWishlisted={product.isWishlisted}
              variant="action"
            />}
            <ProductShareActions
              copyFailedLabel={t("sharing.copyFailed")}
              copyLabel={t("sharing.copyLink")}
              copySuccessLabel={t("sharing.copySuccess")}
              description={shareDescription}
              productName={product.name}
              title={t("sharing.title")}
              twitterLabel={t("sharing.twitter")}
              url={canonicalProductUrl}
              whatsappLabel={t("sharing.whatsapp")}
            />
          </div>
        }
        copy={{
          gallery: {
            closeLightbox: t("gallery.closeLightbox"),
            imagePositionTemplate: t.raw("gallery.imagePosition") as string,
            lightboxTitleTemplate: t.raw("gallery.lightboxTitle") as string,
            nextImage: t("gallery.nextImage"),
            openImageTemplate: t.raw("gallery.openImage") as string,
            previousImage: t("gallery.previousImage"),
            selectImageTemplate: t.raw("gallery.selectImage") as string,
          },
          panel: {
            addToCart: t("addToCart"),
            availability: {
              availableTemplate: t.raw("availability.available") as string,
              availableAtLocationTemplate: t.raw(
                "availability.availableAtLocation",
              ) as string,
              outOfStock: t("availability.outOfStock"),
              purchaseUnavailable: t("availability.purchaseUnavailable"),
              unavailableAtLocation: t("availability.unavailableAtLocation"),
              unavailableAtLocationTemplate: t.raw(
                "availability.unavailableAtLocationNamed",
              ) as string,
              uncoveredLocationTemplate: t.raw(
                "availability.deliveryUnavailableAtLocationNamed",
              ) as string,
            },
            price: {
              countdown: {
                days: t("price.countdown.days"),
                expired: t("price.countdown.expired"),
                hours: t("price.countdown.hours"),
                label: t("price.countdown.label"),
                minutes: t("price.countdown.minutes"),
                seconds: t("price.countdown.seconds"),
              },
              discountTemplate: t.raw("price.discount") as string,
              promotion: t("price.promotion"),
              vatInclusive: product.countryCode && !(Number(product.vatRate) > 0) ? "" : t("price.vatInclusive"),
            },
            quantity: {
              decrease: t("quantity.decrease"),
              increase: t("quantity.increase"),
              labelTemplate: t.raw("quantity.label") as string,
              remainingHintTemplate: t.raw(
                "quantity.remainingHint",
              ) as string,
              title: t("quantity.title"),
            },
            options: {
              colorOptionTemplate: t.raw("options.colorOption") as string,
              labels: {
                color: t("options.color"),
                size: t("options.size"),
              },
            },
            ratingLabelTemplate: t.raw("rating.label") as string,
            ratingSummaryTemplate: t.raw("rating.summary") as string,
            socialProof: {
              timesOrdered: t("socialProof.timesOrdered"),
              viewersNow: t("socialProof.viewersNow"),
            },
            skuTemplate: t.raw("sku") as string,
          },
          purchase: {
            adding: t("purchase.adding"),
            errors: {
              cartSessionFailure: t("purchase.errors.cartSessionFailure"),
              invalidInput: t("purchase.errors.invalidInput"),
              invalidPersonalization: t(
                "purchase.errors.invalidPersonalization",
              ),
              locationRequired: t("purchase.errors.locationRequired"),
              outOfStock: t("purchase.errors.outOfStock"),
              productUnavailable: t("purchase.errors.productUnavailable"),
              quantityLimitTemplate: t.raw(
                "purchase.errors.quantityLimit",
              ) as string,
              serviceUnavailable: t("purchase.errors.serviceUnavailable"),
              unavailableAtLocation: t("purchase.errors.unavailableAtLocation"),
              variantInvalid: t("purchase.errors.variantInvalid"),
            },
            sticky: {
              desktopLabel: t("purchase.sticky.desktopLabel"),
              mobileLabel: t("purchase.sticky.mobileLabel"),
            },
            success: {
              checkout: t("purchase.success.checkout"),
              close: t("purchase.success.close"),
              continueShopping: t("purchase.success.continueShopping"),
              countTemplate: t.raw("purchase.success.count") as string,
              title: t("purchase.success.title"),
              totalLabel: t("purchase.success.total"),
            },
          },
        }}
      />

      <div className="mt-8 lg:mt-12">
        <ProductDescription
          description={product.description}
          title={t("descriptionTitle")}
        />
      </div>

      <div className="mt-8 border-t border-gray-200 pt-8 lg:mt-10 lg:pt-10">
        <Suspense
          fallback={
            <ProductReviewsSkeleton
              title={t("reviews.heading")}
              loadingLabel={t("reviews.loading")}
            />
          }
        >
          <ProductReviewsSection productId={product.id} locale={locale} />
        </Suspense>
      </div>
      <Suspense key={product.id} fallback={
        <RecommendationRowSkeleton presentation="pdp" title={t("discovery.relatedTitle")} loadingLabel={t("discovery.loading")} />
      }>
        <ProductRecommendationsSection slug={product.slug} productId={product.id} locale={locale} cityId={cityId}
          accountId={user?.id ?? null} title={t("discovery.relatedTitle")} />
      </Suspense>
      {product.countryCode && <Suspense fallback={null}>
        <ProductRecommendationsSection slug={product.slug} productId={product.id} locale={locale} cityId={cityId}
          accountId={user?.id ?? null} kind="complementary" title={t("countryCatalogue.complementary")} />
      </Suspense>}
    </Container>
  );
}
