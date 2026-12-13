import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getNextPageParam } from "@/lib/api/pagination";
import type { parseAffiliateOrders } from "../api/parse-affiliate-panel-data";
import { affiliateOrderStatuses, type AffiliateOrderStatus, type OrdersFilter } from "../utils/affiliate-panel-filters";

function ordersHref(status?: AffiliateOrderStatus, page?: number) {
  return { pathname: "/affiliate/orders", query: { status, page: page === 1 ? undefined : page } };
}

export async function AffiliateOrders({ locale, filter, data, error }: {
  locale: Locale;
  filter: OrdersFilter;
  data?: ReturnType<typeof parseAffiliateOrders>;
  error?: "restricted" | "unavailable";
}) {
  const t = await getTranslations({ locale, namespace: "AffiliatePanel" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Riyadh" });
  const money = (value: string, currency: {code: string; decimals: number}) => new Intl.NumberFormat(locale, {
    style: "currency", currency: currency.code, minimumFractionDigits: currency.decimals,
    maximumFractionDigits: currency.decimals,
  }).format(value as `${number}`);
  const pagination = data?.pagination;
  const outOfRange = pagination && pagination.current_page > pagination.last_page;
  const nextPage = pagination ? getNextPageParam(pagination) : undefined;

  return (
    <div className="space-y-5">
      <h1 className="text-h2 font-bold">{t("orders.title")}</h1>
      <nav aria-label={t("orders.filter")} className="flex flex-wrap gap-2">
        {[undefined, ...affiliateOrderStatuses].map((status) => (
          <Link key={status ?? "all"} href={ordersHref(status)} prefetch={false}
            aria-current={filter.status === status ? "true" : undefined}
            className={buttonVariants({ variant: filter.status === status ? "primary" : "outline" })}>
            {t(`orders.status.${status ?? "all"}`)}
          </Link>
        ))}
      </nav>
      {error ? <p role="alert" className="rounded-md bg-gold-50 p-4">{t(`reads.${error}`)}</p> : null}
      {outOfRange ? (
        <div className="space-y-3">
          <p role="status">{t("orders.outOfRange")}</p>
          <Link href={ordersHref(filter.status)} prefetch={false} className={buttonVariants({ variant: "outline" })}>{t("orders.first")}</Link>
        </div>
      ) : null}
      {data && !outOfRange ? (
        <>
          {data.orders.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {data.orders.map((order) => {
                const showAdjustment = Number(order.adjustment) !== 0 || Boolean(order.adjustmentLabel);
                return (
                  <li key={order.orderNumber} className="min-w-0 space-y-3 rounded-lg border border-border bg-background p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="break-all text-h4 font-bold"><bdi>{order.orderNumber}</bdi></h2>
                      <time className="type-body text-gray-700" dateTime={order.date}>{date.format(new Date(order.date))}</time>
                    </div>
                    <p className="break-words type-body font-bold text-gold-900">{order.statusLabel}</p>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div><dt>{t("orders.base")}</dt><dd><bdi>{money(order.base, order.currency)}</bdi></dd></div>
                      <div><dt>{t("orders.commission")}</dt><dd><bdi>{money(order.commission, order.currency)}</bdi></dd></div>
                      {showAdjustment ? <div className="min-w-0">
                        <dt className="break-words">{order.adjustmentLabel || t("orders.adjustment")}</dt>
                        <dd><bdi>{money(order.adjustment, order.currency)}</bdi></dd>
                      </div> : null}
                    </dl>
                  </li>
                );
              })}
            </ul>
          ) : <p role="status" className="rounded-lg border border-border bg-background p-4">{t(filter.status ? "orders.emptyFiltered" : "orders.empty")}</p>}
          {pagination && pagination.last_page > 1 ? (
            <nav aria-label={t("orders.pagination")} className="flex flex-wrap items-center gap-3">
              {pagination.current_page > 1 ? (
                <Link href={ordersHref(filter.status, pagination.current_page - 1)} prefetch={false} rel="prev" className={buttonVariants({ variant: "outline" })}>{t("orders.previous")}</Link>
              ) : null}
              <span className="type-body">{t("orders.page", { current: pagination.current_page, total: pagination.last_page })}</span>
              {nextPage ? (
                <Link href={ordersHref(filter.status, nextPage)} prefetch={false} rel="next" className={buttonVariants({ variant: "outline" })}>{t("orders.next")}</Link>
              ) : null}
            </nav>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
