import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AffiliateFooterLinks } from "@/features/affiliate-program/components/affiliate-footer-links";

import { Container } from "@/components/ui/container";
import type { PublicSettings } from "@/features/settings/types/public-settings.types";
import { EnabledPaymentLogos } from "@/features/checkout/components/enabled-payment-logos";
import { getLocale } from "next-intl/server";

import FooterBottom from "./footer-bottom/FooterBottom";
import FooterBrand from "./footer-brand/FooterBrand";
import FooterLinksColumn from "./footer-links/FooterLinksColumn";
import NewsLetter from "./news-letter/NewsLetter";

const quickLinks = [
  { href: "/about-us", key: "about" },
  { href: "/returns", key: "returns" },
  { href: "/shipping", key: "shipping" },
  { href: "/terms", key: "terms" },
  { href: "/privacy", key: "privacy" },
  { href: "/contact", key: "complaints" },
] as const;

const storeDestinations = {
  "app-store": "https://www.apple.com/app-store/",
  "google-play": "https://play.google.com/store",
} as const;

export type FooterShoppingLink = {
  href: string;
  label: string;
};

type FooterProps = {
  shoppingLinks: Promise<FooterShoppingLink[]>;
  catalogueOnly?: boolean;
  settings?: PublicSettings | null;
};

export default async function Footer({ shoppingLinks, catalogueOnly = false, settings }: FooterProps) {
  const [t, resolvedShoppingLinks, locale] = await Promise.all([
    getTranslations("Common.footer"),
    shoppingLinks,
    getLocale(),
  ]);

  const translatedQuickLinks = quickLinks.map(({ href, key }) => ({
    href,
    label: t(`quickLinks.items.${key}`),
  }));

  const stores = (
    Object.keys(storeDestinations) as Array<keyof typeof storeDestinations>
  ).map((store) => ({
    eyebrow: t(`stores.${store}.eyebrow`),
    href: storeDestinations[store],
    name: t(`stores.${store}.name`),
    store,
  }));

  return (
    <footer className="w-full overflow-x-clip bg-gray-1000 text-gray-0">
      <Container
        size="full"
        className="grid min-h-[var(--footer-columns-min-height)] grid-cols-1 gap-10 py-10 md:grid-cols-2 md:gap-x-12 xl:grid-cols-[var(--footer-desktop-columns)] xl:justify-between xl:gap-x-0 xl:px-[var(--footer-desktop-padding-inline)] xl:pt-13 xl:pb-7"
      >
        <FooterBrand
          description={t("brand.description")}
          logoLabel={t("brand.homeLabel")}
          stores={stores}
        />

        {!catalogueOnly && <Suspense fallback={<FooterLinksColumn
          id="footer-quick-links"
          title={t("quickLinks.title")}
          links={translatedQuickLinks}
        />}>
          <AffiliateFooterLinks title={t("quickLinks.title")} links={translatedQuickLinks} />
        </Suspense>}
        {catalogueOnly && <FooterLinksColumn
          id="footer-quick-links"
          title={t("quickLinks.title")}
          links={translatedQuickLinks}
        />}

        <FooterLinksColumn
          id="footer-shopping-links"
          title={t("shopping.title")}
          links={resolvedShoppingLinks}
        />

        {!catalogueOnly && <NewsLetter
          title={t("newsletter.title")}
          description={t("newsletter.description")}
          emailLabel={t("newsletter.emailLabel")}
          placeholder={t("newsletter.placeholder")}
          submitLabel={t("newsletter.submit")}
        />}
      </Container>

      <FooterBottom
        paymentMethods={catalogueOnly ? "" : t("bottom.paymentMethods")}
        paymentLogos={!catalogueOnly ? <EnabledPaymentLogos locale={locale} /> : null}
        settings={settings}
        registrationLabel={t("bottom.registration")}
        vatLabel={t("bottom.vat")}
        verificationLabel={t("bottom.verification")}
        copyright={t("bottom.copyright")}
      />
    </footer>
  );
}
