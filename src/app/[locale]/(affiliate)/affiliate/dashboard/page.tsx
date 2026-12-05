import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { AffiliateShell } from "@/features/affiliate-panel/components/affiliate-shell";
import { AffiliateDashboard } from "@/features/affiliate-panel/components/affiliate-dashboard";
import { getAffiliateDashboard } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import { readAffiliatePanelData } from "@/features/affiliate-panel/server/read-affiliate-panel-data";
import { parseDashboardFilter, type AffiliateQuery } from "@/features/affiliate-panel/utils/affiliate-panel-filters";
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
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<AffiliateQuery>;
}) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  enforceAffiliateStep(locale, affiliate.nextStep, null);
  const query = await searchParams;
  const filter = parseDashboardFilter(query);
  const result = filter
    ? await readAffiliatePanelData(locale, (token) => getAffiliateDashboard(locale, token, filter))
    : { data: undefined };
  return (
    <AffiliateShell affiliate={affiliate} locale={locale} current="dashboard" banner={result.data?.banner}>
      <AffiliateDashboard locale={locale} query={query} filter={filter} {...result} />
    </AffiliateShell>
  );
}
