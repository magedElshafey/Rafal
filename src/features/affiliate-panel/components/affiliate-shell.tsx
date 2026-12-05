import type { ReactNode } from "react";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import AppLogo from "@/components/shared/AppLogo";
import { Button } from "@/components/ui/button";
import { logoutAffiliate } from "@/features/affiliate-panel/actions/logout-affiliate";
import type { AffiliateIdentity } from "@/features/affiliate-panel/types/affiliate-panel.types";

export async function AffiliateShell({
  affiliate,
  children,
  locale,
}: {
  affiliate: AffiliateIdentity;
  children: ReactNode;
  locale: Locale;
}) {
  const t = await getTranslations("AffiliatePanel");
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
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        {affiliate.banner ? (
          <p className="mb-6 rounded-md border border-gold-200 bg-gold-50 p-4 type-body text-gray-800" role="status">
            {affiliate.banner}
          </p>
        ) : null}
        {children}
      </main>
    </div>
  );
}
