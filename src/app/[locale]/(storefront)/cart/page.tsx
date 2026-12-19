import { getStoreRoute } from "@/i18n/routing";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { getCurrentCart } from "@/features/cart/server/cart-boundary";
import { CartPage } from "@/features/cart/components/cart-page";
import { readGuestCityId } from "@/features/location/server/guest-city-session";
import { getOffersData } from "@/features/offers/api/get-offers-data";
import { getPublicSettings } from "@/features/settings/server/public-settings-boundary";
import { ApiError } from "@/lib/api/api-error";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function CartRoute() {
  const locale = await getLocale();
  const selectedCityId = await readGuestCityId(getStoreRoute(locale).country);
  const userPromise = getCurrentUser();
  const couponDiscoveryPromise = userPromise.then(async (user) => {
    if (!user) return { coupons: [], failed: false } as const;
    try {
      const offers = await getOffersData({
        locale,
        cityId: selectedCityId,
        page: 1,
      });
      return { coupons: offers.coupons, failed: false } as const;
    } catch {
      return { coupons: [], failed: true } as const;
    }
  });
  const [cart, settings, t, attributeT, user, couponDiscovery] = await Promise.all([
    getCurrentCart(locale, selectedCityId ?? undefined).catch(error => {
      if (error instanceof ApiError && error.status === 409) return null;
      throw error;
    }),
    getPublicSettings(locale),
    getTranslations({ locale, namespace: "Common.cartPage" }),
    getTranslations({ locale, namespace: "Common.productDetails.options" }),
    userPromise,
    couponDiscoveryPromise,
  ]);

  if (!cart) return (
    <Container className="main-content-spacing pb-12 lg:px-[3.75rem]">
      <Breadcrumbs className="mb-6" label={t("breadcrumbs.label")} items={[{ label: t("breadcrumbs.home"), href: "/" }, { label: t("title") }]} />
      <section role="alert" className="rounded-lg border border-gold-500 bg-gold-50 px-5 py-8">
        <h1 className="text-h2 font-bold">{t("title")}</h1>
        <p className="mt-3">{t("errors.countryConflict")}</p>
        <Link href="/" className="mt-5 inline-block underline">{t("empty.continueShopping")}</Link>
      </section>
    </Container>
  );

  return (
    <Container className="main-content-spacing pb-12 lg:px-[3.75rem]">
      <Breadcrumbs className="mb-6" label={t("breadcrumbs.label")} items={[{ label: t("breadcrumbs.home"), href: "/" }, { label: t("title") }]} />
      <CartPage
        accountId={user?.id ?? null}
        accountFirstName={user?.firstName ?? ""}
        canUseCoupons
        availableCoupons={couponDiscovery.coupons}
        couponDiscoveryFailed={couponDiscovery.failed}
        initialCart={cart}
        locale={locale}
        maxQuantity={settings.maxCartItemQuantity}
        copy={{
          title: t("title"), emptyTitle: t("empty.title"), emptyDescription: t("empty.description"), continueShopping: t("empty.continueShopping"),
          clear: t("actions.clear"), clearing: t("actions.clearing"), remove: t("actions.remove"), removing: t("actions.removing"),
          increase: t("quantity.increase"), decrease: t("quantity.decrease"), quantity: t("quantity.label"), unitPrice: t("line.unitPrice"), lineTotal: t("line.total"), personalization: t("line.personalization"), sku: t("line.sku"),
          variantAttributeLabels: { color: attributeT("color"), size: attributeT("size") },
          stock: { ok: t("stock.ok"), low: t("stock.low"), outOfStock: t("stock.outOfStock") },
          summary: t("summary.title"), subtotal: t("summary.subtotal"), productDiscount: t("summary.productDiscount"), personalizationTotal: t("summary.personalization"), giftWrap: t("summary.giftWrap"), shipping: t("summary.shipping"), couponDiscount: t("summary.couponDiscount"), affiliateDiscount: t("summary.affiliateDiscount"), firstOrderDiscount: t.raw("summary.firstOrderDiscount"), freeShippingByProducts: t("summary.freeShippingByProducts"), freeShippingPrice: t("summary.freeShippingPrice"), amountDue: t("summary.amountDue"), vatIncluded: t("summary.vatIncluded"), rounding: t("summary.rounding"), total: t("summary.total"), checkout: t("summary.checkout"), freeShippingQualified: t("summary.freeShippingQualified"), freeShippingRemaining: t("summary.freeShippingRemaining"),
          availability: { unavailable: t("availability.unavailable"), unconfirmed: t("availability.unconfirmed"), checkoutUnavailable: t("availability.checkoutUnavailable") },
          coupon: { affiliateDiscount: t("coupon.affiliateDiscount"), oneCode: t("coupon.oneCode"), uncertain: t("coupon.uncertain"), refresh: t("coupon.refresh"), label: t("coupon.label"), codeLabel: t("coupon.codeLabel"), codePlaceholder: t("coupon.codePlaceholder"), apply: t("coupon.apply"), applyAction: t("coupon.applyAction"), applying: t("coupon.applying"), remove: t("coupon.remove"), removeAction: t("coupon.removeAction"), removing: t("coupon.removing"), available: t("coupon.available"), invalid: t("coupon.invalid"), invalidated: t("coupon.invalidated"), serviceError: t("coupon.serviceError"), discoveryError: t("coupon.discoveryError"), sessionExpired: t("coupon.sessionExpired"), applied: t("coupon.applied"), minimumOrder: t("coupon.minimumOrder"), maximumDiscount: t("coupon.maximumDiscount"), expires: t("coupon.expires") },
          errors: { generic: t("errors.generic"), countryConflict: t("errors.countryConflict"), validation: t("errors.validation"), quantityLimit: t("errors.quantityLimit", { max: "{max}" }), stockLimit: t("errors.stockLimit", { max: "{max}" }), notFound: t("errors.notFound"), retry: t("errors.retry") },
        }}
      />
    </Container>
  );
}
