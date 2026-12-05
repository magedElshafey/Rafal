import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { getAffiliateCode } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import { AffiliateCode } from "@/features/affiliate-panel/components/affiliate-code";
import { AffiliateShell } from "@/features/affiliate-panel/components/affiliate-shell";
import { enforceAffiliateStep, requireAffiliate } from "@/features/affiliate-panel/server/affiliate-boundary";
import { readAffiliatePanelData } from "@/features/affiliate-panel/server/read-affiliate-panel-data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.code");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function AffiliateCodePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  enforceAffiliateStep(locale, affiliate.nextStep, null);
  const result = await readAffiliatePanelData(locale, (token) => getAffiliateCode(locale, token));
  return (
    <AffiliateShell affiliate={affiliate} locale={locale} current="code">
      <AffiliateCode locale={locale} {...result} />
    </AffiliateShell>
  );
}
