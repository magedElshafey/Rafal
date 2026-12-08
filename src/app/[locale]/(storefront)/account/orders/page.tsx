import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { OrderFilterNavigation } from "@/features/orders/components/order-filter-navigation";
import { OrderListItem } from "@/features/orders/components/order-list-item";
import { OrdersPagination } from "@/features/orders/components/orders-pagination";
import { getCurrentUserOrdersPage, getCurrentUserOrderCountries } from "@/features/orders/server/orders-boundary";
import { getStoreRoute } from "@/i18n/routing";
import { buildOrdersListHref } from "@/features/orders/utils/orders-search-params";
import type { OrdersPage as OrdersPageData } from "@/features/orders/types/order.types";
import { getOrderCustomerStatuses } from "@/features/orders/utils/order-filters";
import {
  parseOrderFilter,
  parseOrdersPage,
} from "@/features/orders/utils/orders-search-params";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type OrdersPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const [params, locale] = await Promise.all([searchParams, getLocale()]);
  const filter = parseOrderFilter(params.filter);
  const page = parseOrdersPage(params.page);
  const customerStatuses = getOrderCustomerStatuses(filter);
  const countries = process.env.RAFAL_MULTI_COUNTRY === "1" ? await getCurrentUserOrderCountries(locale).catch(() => []) : [];
  const country = countries.some(row => row.code === params.country) ? String(params.country) : getStoreRoute(locale).country;
  const countryLabel = await getTranslations("Common.storePicker");
  const [ordersPage, t] = await Promise.all([
    getCurrentUserOrdersPage(locale, page, customerStatuses, process.env.RAFAL_MULTI_COUNTRY === "1" ? country : undefined).catch(
      (): OrdersPageData | null => null,
    ),
    getTranslations("Account.orders"),
  ]);

  return (
    <div>
      <h1 className="text-h2 font-bold text-gray-1000">{t("title")}</h1>
      {countries.length > 0 && <nav aria-label={countryLabel("country")} className="mt-5 flex flex-wrap gap-2">
        {countries.map(row => <Link key={row.code} href={buildOrdersListHref({ filter, country: row.code })}
          aria-current={row.code === country ? "page" : undefined}
          className={buttonVariants({ size: "sm", variant: row.code === country ? "secondary" : "outline" })}>
          {row.name} ({new Intl.NumberFormat(locale).format(row.count)})
        </Link>)}
      </nav>}
      <div className="mt-5">
        <OrderFilterNavigation
          country={countries.length ? country : undefined}
          activeFilter={filter}
          label={t("filters.label")}
          labels={{
            all: t("filters.all"),
            "in-progress": t("filters.inProgress"),
            completed: t("filters.completed"),
            cancelled: t("filters.cancelled"),
          }}
        />
      </div>
      <div className="mt-6">
        {ordersPage === null ? (
          <ErrorState
            title={t("error.title")}
            description={t("error.description")}
          />
        ) : ordersPage.orders.length === 0 ? (
          <ErrorState
            title={t("empty.title")}
            description={t("empty.description")}
            action={
              <Link
                href="/products"
                className={buttonVariants({ size: "md", variant: "primary" })}
              >
                {t("empty.cta")}
              </Link>
            }
          />
        ) : (
          <>
            <ul className="overflow-hidden rounded-lg border border-gray-200 bg-gray-0">
              {ordersPage.orders.map((order) => (
                <OrderListItem
                  key={order.orderNumber}
                  order={order}
                  locale={locale}
                  confirmedLabel={t("status.confirmed")}
                  detailsLabel={t("detailsLink", {
                    number: order.displayNumber,
                  })}
                  itemCountLabel={t("itemCount", {
                    count: order.itemsCount,
                  })}
                />
              ))}
            </ul>
            <OrdersPagination
              country={countries.length ? country : undefined}
              activeFilter={filter}
              currentPage={ordersPage.pagination.currentPage}
              lastPage={ordersPage.pagination.lastPage}
              nextLabel={t("pagination.next")}
              pageLabel={t("pagination.page", {
                current: ordersPage.pagination.currentPage,
                total: ordersPage.pagination.lastPage,
              })}
              previousLabel={t("pagination.previous")}
            />
          </>
        )}
      </div>
    </div>
  );
}
