import type { ReactNode } from "react";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import AppLogo from "@/components/shared/AppLogo";
import { Button } from "@/components/ui/button";
import { logoutAffiliate } from "@/features/affiliate-panel/actions/logout-affiliate";
import type { AffiliateIdentity } from "@/features/affiliate-panel/types/affiliate-panel.types";
import { Link } from "@/i18n/navigation";

const panelLinks = {
  dashboard: "/affiliate/dashboard",
  code: "/affiliate/code",
  orders: "/affiliate/orders",
  payouts: "/affiliate/payouts",
} as const;

export async function AffiliateShell({
  affiliate,
  children,
  locale,
  current,
  banner,
}: {
  affiliate: AffiliateIdentity;
  children: ReactNode;
  locale: Locale;
  current?: keyof typeof panelLinks;
  banner?: string | null;
}) {
  const t = await getTranslations("AffiliatePanel");
  const accountBanner = affiliate.banner ?? banner;
  return (
    <div className="min-h-dvh bg-page">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <AppLogo aria-label={t("brandHome")} />
            <span className="hidden type-body-sm text-gray-600 sm:inline">{t("panelName")}</span>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden max-w-48 truncate type-body-sm text-gray-700 sm:inline">{affiliate.name}</span>
            <form action={logoutAffiliate}>
              <input type="hidden" name="locale" value={locale} />
              <Button size="sm" variant="outline" type="submit">{t("logout")}</Button>
            </form>
          </div>
        </div>
        {current ? (
          <nav aria-label={t("panelName")} className="mx-auto flex max-w-6xl flex-wrap gap-x-2 px-4 sm:px-6">
            {(["dashboard", "code", "orders", "payouts"] as const).map((section) => (
              <Link key={section} href={panelLinks[section]} prefetch={false} aria-current={current === section ? "page" : undefined}
                className="inline-flex min-h-11 items-center border-b-2 border-transparent px-2 type-body focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:border-gold-700 aria-[current=page]:font-bold">
                {t(`${section}.title`)}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        {accountBanner ? (
          <p className="mb-6 rounded-md border border-gold-200 bg-gold-50 p-4 type-body text-gray-800" role="status">
            {accountBanner}
          </p>
        ) : null}
        {children}
      </main>
    </div>
  );
}
