import { getStoreRoute } from "@/i18n/routing";
import { vatInclusiveAmount } from "@/lib/vat-presentation";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Container } from "@/components/ui/container";
import {
  getAddressPage,
  isRecoverableAddressListError,
} from "@/features/addresses/server/address-boundary";
import type { Address } from "@/features/addresses/types/address.types";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { getCurrentCart } from "@/features/cart/server/cart-boundary";
import {
  CheckoutPage,
  type CheckoutPageCopy,
} from "@/features/checkout/components/checkout-page";
import type {
  CheckoutDestination,
  CheckoutGiftWrapConfig,
} from "@/features/checkout/types/checkout.types";
import { getPublicSettings } from "@/features/settings/server/public-settings-boundary";
import { getLoyaltySummary } from "@/features/loyalty/api/loyalty-api.server";
import { readCurrentCheckoutPaymentMethods } from "@/features/checkout/server/checkout-boundary";
import { getStoreCities } from "@/features/location/api/store-directory";
import {
  getVariantAttributeEntries,
  getVariantAttributeLabel,
} from "@/lib/variant-attributes";

export const metadata: Metadata = { robots: { index: false, follow: false } };

function parseBackendId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function savedDestination(
  address: Address,
): Extract<CheckoutDestination, { kind: "saved-address" }> | null {
  const addressId = parseBackendId(address.id);
  return addressId
    ? { kind: "saved-address", addressId, cityId: address.city.id }
    : null;
}

async function readAddresses(
  locale: Awaited<ReturnType<typeof getLocale>>,
): Promise<{ addresses: readonly Address[]; unavailable: boolean }> {
  try {
    const [page, cities] = await Promise.all([getAddressPage(locale, 1), getStoreCities(locale, getStoreRoute(locale).country)]);
    const cityIds = new Set(cities.map(city => city.id));
    return { addresses: page.items.filter(address => cityIds.has(address.city.id)), unavailable: false };
  } catch (error) {
    if (isRecoverableAddressListError(error)) {
      return { addresses: [], unavailable: true };
    }
    throw error;
  }
}

async function readGiftWrapConfig(locale: Awaited<ReturnType<typeof getLocale>>): Promise<CheckoutGiftWrapConfig | null> {
  try {
    const settings = await getPublicSettings(locale);
    return {
      enabled: settings.giftWrapEnabled,
      fee: settings.giftWrapFee,
      currency: settings.currency,
    };
  } catch {
    return null;
  }
}

export default async function CheckoutRoute() {
  const locale = await getLocale();
  const paymentDiscovery = readCurrentCheckoutPaymentMethods(locale);
  const [cart, user, t, attributeT, giftWrapConfig] = await Promise.all([
    getCurrentCart(locale),
    getCurrentUser(),
    getTranslations({ locale, namespace: "Common.checkoutPage" }),
    getTranslations({ locale, namespace: "Common.productDetails.options" }),
    readGiftWrapConfig(locale),
  ]);
  const giftRecipient = cart.gift.isGift ? cart.gift.recipient : null;
  const [addressState, maxRedeemPercent] = await Promise.all([
    user && !giftRecipient
      ? readAddresses(locale)
      : Promise.resolve({ addresses: [], unavailable: false }),
    user && cart.lines.length > 0
      ? getLoyaltySummary(locale).then(summary => summary.howItWorks.maxRedeemPercent).catch(() => null)
      : Promise.resolve(null),
  ]);

  let initialDestination: CheckoutDestination | null = null;
  if (giftRecipient) {
    initialDestination = {
      kind: "gift-recipient",
      recipient: {
        recipientName: giftRecipient.name,
        recipientPhone: giftRecipient.phone,
        cityId: giftRecipient.city.id,
        district: giftRecipient.district,
        streetDetails: giftRecipient.streetDetails,
      },
    };
  } else {
    const preferredAddresses = [
      ...addressState.addresses.filter((address) => address.isDefault),
      ...addressState.addresses.filter((address) => !address.isDefault),
    ];
    for (const address of preferredAddresses) {
      initialDestination = savedDestination(address);
      if (initialDestination) break;
    }
  }

  const copy: CheckoutPageCopy = {
    title: t("title"),
    payment: {
      title: t("payment.title"),
      notice: t(getStoreRoute(locale).country === "SA" ? "payment.notice" : "payment.internationalNotice"),
      chooseMethod: t("payment.chooseMethod"),
      submissionNotice: t("payment.submissionNotice", { method: "{method}" }),
      selectionUnavailable: t(getStoreRoute(locale).country === "SA" ? "payment.selectionUnavailable" : "payment.internationalSelection"),
      loading: t("payment.loading"),
      unavailable: t(getStoreRoute(locale).country === "SA" ? "payment.unavailable" : "payment.internationalUnavailable"),
      empty: t(getStoreRoute(locale).country === "SA" ? "payment.empty" : "payment.internationalEmpty"),
      disabled: t("payment.disabled"),
      bnplUnavailable: t("payment.bnplUnavailable"),
      bnplInstallments: t("payment.bnplInstallments", { count: "{count}" }),
      bnplInstallmentAmount: t("payment.bnplInstallmentAmount", { count: "{count}", amount: "{amount}" }),
      methods: {
        card: { label: t(getStoreRoute(locale).country === "SA" ? "payment.methods.card.label" : "payment.internationalCardLabel"), description: t("payment.methods.card.description") },
        apple_pay: { label: t("payment.methods.apple_pay.label"), description: t("payment.methods.apple_pay.description") },
        bank_transfer: { label: t("payment.methods.bank_transfer.label"), description: t("payment.methods.bank_transfer.description") },
        tap: { label: t("payment.methods.tap.label"), description: t("payment.methods.tap.description") },
        cod: { label: t("payment.methods.cod.label"), description: t("payment.methods.cod.description") },
        tabby: { label: t("payment.methods.tabby.label"), description: t("payment.methods.tabby.description") },
      },
    },
    emptyCart: {
      title: t("emptyCart.title"),
      description: t("emptyCart.description"),
      action: t("emptyCart.action"),
    },
    destination: {
      title: t("destination.title"),
      gift: {
        label: t("destination.gift.label"),
        description: t("destination.gift.description"),
        editor: {
          edit: t("destination.gift.edit"),
          title: t("destination.gift.editor.title"),
          close: t("destination.gift.editor.close"),
          save: t("destination.gift.editor.save"),
          saving: t("destination.gift.editor.saving"),
          cancel: t("destination.gift.editor.cancel"),
          required: t("destination.errors.required"),
          invalidPhone: t("destination.errors.invalidPhone"),
          validationError: t("destination.gift.editor.validationError"),
          sessionError: t("destination.gift.editor.sessionError"),
          serviceError: t("destination.gift.editor.serviceError"),
          fields: {
            name: t("destination.fields.recipientName"),
            phone: t("destination.fields.recipientPhone"),
            city: t("destination.fields.city"),
            district: t("destination.fields.district"),
            streetDetails: t("destination.fields.streetDetails"),
            selectCity: t("destination.cityOptions.select"),
            cityDialog: {
              title: t("destination.gift.editor.cityDialog.title"),
              description: t(
                "destination.gift.editor.cityDialog.description",
              ),
              loading: t("destination.cityOptions.loading"),
              empty: t("destination.cityOptions.empty"),
              unavailable: t("destination.cityOptions.unavailable"),
              close: t("destination.gift.editor.cityDialog.close"),
              searchLabel: t(
                "destination.gift.editor.cityDialog.searchLabel",
              ),
              searchPlaceholder: t(
                "destination.gift.editor.cityDialog.searchPlaceholder",
              ),
              searchNoResults: t(
                "destination.gift.editor.cityDialog.searchNoResults",
              ),
            },
          },
        },
      },
      saved: {
        title: t("destination.saved.title"),
        defaultLabel: t("destination.saved.defaultLabel"),
        unavailable: t("destination.saved.unavailable"),
      },
      oneTime: {
        show: t("destination.oneTime.show"),
        hide: t("destination.oneTime.hide"),
        committed: t("destination.oneTime.committed"),
        submit: t("destination.oneTime.submit"),
      },
      fields: {
        recipientName: t("destination.fields.recipientName"),
        recipientPhone: t("destination.fields.recipientPhone"),
        city: t("destination.fields.city"),
        district: t("destination.fields.district"),
        streetDetails: t("destination.fields.streetDetails"),
      },
      cityOptions: {
        select: t("destination.cityOptions.select"),
        loading: t("destination.cityOptions.loading"),
        empty: t("destination.cityOptions.empty"),
        unavailable: t("destination.cityOptions.unavailable"),
        retry: t("destination.cityOptions.retry"),
      },
      errors: {
        required: t("destination.errors.required"),
        invalidPhone: t("destination.errors.invalidPhone"),
        validation: t("destination.errors.validation"),
      },
    },
    buyer: {
      title: t("buyer.title"),
      name: t("buyer.name"),
      email: t("buyer.email"),
      phone: t("buyer.phone"),
      submit: t("buyer.submit"),
      committed: t("buyer.committed"),
      required: t("buyer.required"),
      invalidEmail: t("buyer.invalidEmail"),
      invalidPhone: t("buyer.invalidPhone"),
      validation: t("buyer.validation"),
    },
    giftWrap: {
      title: t("giftWrap.title"),
      description: t("giftWrap.description"),
      messageLabel: t("giftWrap.messageLabel"),
      saveMessage: t("giftWrap.saveMessage"),
      savingMessage: t("giftWrap.savingMessage"),
      updating: t("giftWrap.updating"),
      unsaved: t("giftWrap.unsaved"),
      validationError: t("giftWrap.validationError"),
      sessionError: t("giftWrap.sessionError"),
      serviceError: t("giftWrap.serviceError"),
    },
    shipping: {
      title: t("shipping.title"),
      waiting: t("shipping.waiting"),
      loading: t("shipping.loading"),
      retry: t("shipping.retry"),
      refreshing: t("shipping.refreshing"),
      free: t("shipping.free"),
      error: {
        title: t("shipping.error.title"),
        description: t("shipping.error.description"),
      },
      coverage: {
        title: t("shipping.coverage.title"),
        description: t("shipping.coverage.description"),
      },
      unavailable: {
        title: t("shipping.unavailable.title"),
        description: t("shipping.unavailable.description"),
        line: t.raw("shipping.unavailable.line"),
        backToCart: t("shipping.unavailable.backToCart"),
      },
      noOptions: {
        title: t("shipping.noOptions.title"),
        description: t("shipping.noOptions.description"),
      },
    },
    summary: {
      title: t("summary.title"),
      waiting: t("summary.waiting"),
      unavailable: t("summary.unavailable"),
      subtotal: t("summary.subtotal"),
      productDiscount: t("summary.productDiscount"),
      personalization: t("summary.personalization"),
      giftWrap: t("summary.giftWrap"),
      codFee: t("summary.codFee"),
      shipping: t("summary.shipping"),
      shippingPending: t("summary.shippingPending"),
      couponDiscount: t("summary.couponDiscount"),
      affiliateDiscount: t("summary.affiliateDiscount"),
      firstOrderDiscount: t.raw("summary.firstOrderDiscount"),
      freeShippingPrice: t("summary.freeShippingPrice"),
      amountDue: t("summary.amountDue"),
      changed: t("summary.changed"),
      retry: t("summary.retry"),
      vat: t.raw("summary.vat"),
      rounding: t("summary.rounding"),
      total: t("summary.total"),
      quantity: t("summary.quantity"),
      personalizedWith: t("summary.personalizedWith"),
      products: t("summary.products"),
    },
    place: {
      submit: t("place.submit"),
      submitting: t("place.submitting"),
      error: t("place.error"),
      outcomeUnknown: t("place.outcomeUnknown"),
      orderCreated: t("place.orderCreated"),
      checkoutChanged: t("place.checkoutChanged"),
      selfReferral: t("place.selfReferral"),
      emailRequired: t("place.emailRequired"),
      unavailableTitle: t("place.unavailableTitle"),
      unavailableDescription: t("place.unavailableDescription"),
      backToCart: t("place.backToCart"),
    },
  };

  return (
    <Container className="main-content-spacing pb-12 lg:px-[3.75rem]">
      <CheckoutPage
        key={`${getStoreRoute(locale).country}:${user?.id ?? "guest"}`}
        maxRedeemPercent={maxRedeemPercent}
        addresses={addressState.addresses}
        addressesUnavailable={addressState.unavailable}
        cartEmpty={cart.lines.length === 0}
        copy={copy}
        paymentDiscovery={paymentDiscovery}
        giftWrapConfig={giftWrapConfig}
        initialGift={cart.gift}
        initialCart={cart}
        initialDestination={initialDestination}
        isAuthenticated={user !== null}
        summaryItems={cart.lines.map((line) => ({
          id: line.id,
          imageSrc: line.product.image?.src ?? null,
          lineTotal: { ...line.lineTotal, amount: vatInclusiveAmount(line.lineTotal.amount, cart.summary.vat.rate) },
          name: line.product.name,
          personalizationText: line.personalization?.text ?? null,
          productSlug: line.product.slug,
          quantity: line.quantity,
          variantAttributes: getVariantAttributeEntries(
            line.variant.attributes,
          ).map(([name, value]) => ({
            key: name,
            label: getVariantAttributeLabel(name, {
              color: attributeT("color"),
              size: attributeT("size"),
            }),
            value,
          })),
        }))}
        locale={locale}
      />
    </Container>
  );
}
