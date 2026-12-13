import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";
import { getPathname, Link } from "@/i18n/navigation";
import type { parseAffiliateDashboard } from "../api/parse-affiliate-panel-data";
import { affiliatePeriods, isAffiliateDate, type AffiliateQuery, type DashboardFilter } from "../utils/affiliate-panel-filters";

export async function AffiliateDashboard({
  locale, query, filter, data, error,
}: {
  locale: Locale;
  query: AffiliateQuery;
  filter: DashboardFilter | null;
  data?: ReturnType<typeof parseAffiliateDashboard>;
  error?: "restricted" | "unavailable";
}) {
  const t = await getTranslations({ locale, namespace: "AffiliatePanel" });
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: data?.currency.code ?? "SAR",
    minimumFractionDigits: data?.currency.decimals ?? 2, maximumFractionDigits: data?.currency.decimals ?? 2 });
  const count = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const money = (value: string) => currency.format(value as `${number}`);
  return (
    <div className="space-y-6">
      <h1 className="text-h2 font-bold">{t("dashboard.title")}</h1>
      <section className="space-y-4 rounded-lg border border-border bg-background p-4 sm:p-6" aria-labelledby="affiliate-period">
        <h2 id="affiliate-period" className="text-h3">{t("dashboard.period")}</h2>
        <div className="flex flex-wrap gap-2">
          {affiliatePeriods.filter((period) => period !== "custom").map((period) => (
            <Link key={period} prefetch={false} href={{ pathname: "/affiliate/dashboard", query: { period } }}
              aria-current={filter?.period === period ? "true" : undefined}
              className={buttonVariants({ variant: filter?.period === period ? "primary" : "outline" })}>
              {t(`dashboard.periods.${period}`)}
            </Link>
          ))}
        </div>
        <form action={getPathname({ href: "/affiliate/dashboard", locale })} method="get" className="grid gap-3 sm:grid-cols-3 sm:items-start">
          <input type="hidden" name="period" value="custom" />
          <InputField id="affiliate-from" name="from" type="date" label={t("dashboard.from")} required
            defaultValue={isAffiliateDate(query.from) ? query.from : undefined} />
          <InputField id="affiliate-to" name="to" type="date" label={t("dashboard.to")} required
            defaultValue={isAffiliateDate(query.to) ? query.to : undefined} />
          <Button type="submit" variant="outline" className="sm:mt-6">{t("dashboard.periods.custom")}</Button>
        </form>
      </section>
      {!filter || error ? <p role="alert" className="rounded-md bg-gold-50 p-4">{!filter ? t("dashboard.invalidPeriod") : t(`reads.${error}`)}</p> : null}
      {data ? (
        <>
          <section className="space-y-3" aria-labelledby="affiliate-performance">
            <h2 id="affiliate-performance" className="text-h3">{t("dashboard.performance")}</h2>
            <p className="type-body text-gray-700">{date.formatRange(new Date(data.period.from), new Date(data.period.to))}</p>
            <Metrics entries={[
              [t("dashboard.ordersCount"), count.format(data.tiles.ordersCount)],
              [t("dashboard.sales"), money(data.tiles.sales)],
              [t("dashboard.commission"), money(data.tiles.commission)],
            ]} />
          </section>
          <section className="space-y-3" aria-labelledby="affiliate-balances">
            <h2 id="affiliate-balances" className="text-h3">{t("dashboard.balances")}</h2>
            <Metrics entries={[
              [t("dashboard.pending"), money(data.balances.pending)],
              [t("dashboard.available"), money(data.balances.available)],
              [t("dashboard.totalPaid"), money(data.balances.totalPaid)],
              [t("dashboard.minPayout"), money(data.minPayout)],
              [t("dashboard.payoutEligibility"), t(data.canRequestPayout ? "dashboard.eligible" : "dashboard.ineligible")],
            ]} />
          </section>
        </>
      ) : null}
    </div>
  );
}

function Metrics({ entries }: { entries: [string, string][] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-lg border border-border bg-background p-4">
          <dt className="type-body text-gray-700">{label}</dt>
          <dd className="mt-2 break-words text-h3 font-bold"><bdi>{value}</bdi></dd>
        </div>
      ))}
    </dl>
  );
}
