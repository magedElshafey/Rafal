import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { getAffiliateOrders } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import { AffiliateOrders } from "@/features/affiliate-panel/components/affiliate-orders";
import { AffiliateShell } from "@/features/affiliate-panel/components/affiliate-shell";
import { enforceAffiliateStep, requireAffiliate } from "@/features/affiliate-panel/server/affiliate-boundary";
import { readAffiliatePanelData } from "@/features/affiliate-panel/server/read-affiliate-panel-data";
import { parseOrdersFilter, type AffiliateQuery } from "@/features/affiliate-panel/utils/affiliate-panel-filters";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.orders");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function AffiliateOrdersPage({ params, searchParams }: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<AffiliateQuery>;
}) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  enforceAffiliateStep(locale, affiliate.nextStep, null);
  const filter = parseOrdersFilter(await searchParams);
  const result = await readAffiliatePanelData(locale, (token) => getAffiliateOrders(locale, token, filter));
  return (
    <AffiliateShell affiliate={affiliate} locale={locale} current="orders">
      <AffiliateOrders locale={locale} filter={filter} {...result} />
    </AffiliateShell>
  );
}
