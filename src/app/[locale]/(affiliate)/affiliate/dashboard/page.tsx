import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { AffiliateShell } from "@/features/affiliate-panel/components/affiliate-shell";
import {
  enforceAffiliateStep,
  requireAffiliate,
} from "@/features/affiliate-panel/server/affiliate-boundary";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.dashboard");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function AffiliateDashboardPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  enforceAffiliateStep(locale, affiliate.nextStep, null);
  const t = await getTranslations("AffiliatePanel.dashboard");
  return (
    <AffiliateShell affiliate={affiliate} locale={locale}>
      <section className="rounded-lg border border-border bg-background p-5 sm:p-8">
        <p className="type-label text-gold-700">{affiliate.statusLabel}</p>
        <h1 className="mt-2 text-h2 font-bold">{t("welcome", { name: affiliate.name })}</h1>
        <p className="mt-3 max-w-2xl type-body-lg text-gray-600">{t("placeholder")}</p>
      </section>
    </AffiliateShell>
  );
}
