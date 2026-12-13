import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";

import { getStoreRoute, mainStoreCode, routing } from "@/i18n/routing";
import { isCatalogueRoute } from "@/lib/catalogue-scope";
import { resolveStoreContext, storeDirectoryEnabled, unavailableStoreDestination } from "@/features/location/api/store-directory";
import { StoreDirectoryContext } from "@/components/providers/store-directory-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { RafalToaster } from "@/components/ui/rafal-toaster";
import { serverEnv } from "@/config/server-env";
import "../globals.css";

const tajawal = localFont({
  src: [
    { path: "../fonts/Tajawal-Regular.woff2", weight: "400", style: "normal" },
    { path: "../fonts/Tajawal-Medium.woff2", weight: "500", style: "normal" },
    { path: "../fonts/Tajawal-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-tajawal",
  display: "swap",
});

type LocaleLayoutProps = {
  children: ReactNode;
  params: Promise<{
    locale: string;
  }>;
};

export async function generateMetadata({
  params,
}: Pick<LocaleLayoutProps, "params">): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({
    locale,
    namespace: "Metadata",
  });

  return {
    metadataBase: serverEnv.siteUrl,
    title: {
      default: t("siteName"),
      template: `%s | ${t("siteName")}`,
    },
    description: t("siteDescription"),
  };
}

export function generateStaticParams() {
  // Foundation stores resolve at request time. Prerendering every child route
  // would execute commerce and CMS reads that are intentionally gated.
  return routing.locales.filter((locale) => getStoreRoute(locale).country === mainStoreCode)
    .map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: LocaleLayoutProps) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const route = getStoreRoute(locale);
  const context = storeDirectoryEnabled ? await resolveStoreContext(locale) : null;
  if (context) {
    const { store, stores } = context;
    if (!store) {
      const destination = await unavailableStoreDestination(locale, stores);
      if (!destination) notFound();
      redirect(destination);
    }
    if (route.country !== mainStoreCode) {
      const path = (await headers()).get("x-rafal-request-path");
      if (path && path !== `${route.prefix}/` && !isCatalogueRoute(path.slice(route.prefix.length))) {
        redirect(`${route.prefix}?store-notice=foundation`);
      }
    }
  } else if (route.country !== mainStoreCode) {
    redirect(`${getStoreRoute(route.language).prefix}?store-notice=unavailable`);
  }
  const direction = route.language === "ar" ? "rtl" : "ltr";
  const feedback = await getTranslations({ locale, namespace: "Common.feedback" });
  const user = await getCurrentUser(locale);

  return (
    <html className="overflow-x-hidden" lang={locale} dir={direction}>
      <body className={tajawal.variable}>
        <NextIntlClientProvider>
          <StoreDirectoryContext.Provider value={context?.stores ?? []}>
            <QueryProvider key={`${route.country}:${user?.id ?? "guest"}`}>{children}</QueryProvider>
          </StoreDirectoryContext.Provider>
        </NextIntlClientProvider>
        <RafalToaster direction={direction} label={feedback("notifications")} dismissLabel={feedback("dismiss")} />
      </body>
    </html>
  );
}
