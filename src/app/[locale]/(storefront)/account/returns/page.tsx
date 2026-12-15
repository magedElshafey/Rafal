import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { readAccountReturns } from "@/features/order-returns/server/partial-returns.server";
import { parseOrdersPage } from "@/features/orders/utils/orders-search-params";

export default async function MyReturns({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, locale, t] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations("Account.returnTracking"),
  ]);
  const filter =
    params.filter === "open" || params.filter === "closed"
      ? params.filter
      : "all";
  const page = parseOrdersPage(params.page);
  const data = await readAccountReturns(locale, filter, page).catch(() => null);
  const href = (value: string, n = 1) =>
    `/account/returns?filter=${value}&page=${n}`;
  return (
    <section className="space-y-5">
      <h1 className="text-h2 font-bold">{t("myReturns")}</h1>
      <nav aria-label={t("myReturns")} className="flex gap-2">
        {(["all", "open", "closed"] as const).map((f) => (
          <Link
            key={f}
            href={href(f)}
            aria-current={filter === f ? "page" : undefined}
            className={buttonVariants({
              variant: filter === f ? "secondary" : "outline",
              size: "sm",
            })}
          >
            {t(f)}
          </Link>
        ))}
      </nav>
      {!data ? (
        <p role="alert">
          {t("loadFailed")}{" "}
          <Link href={href(filter, page)}>{t("refresh")}</Link>
        </p>
      ) : (
        <>
          {!data.items.length && <p>{t("empty")}</p>}
          <ul className="divide-y rounded-lg border border-gray-200">
            {data.items.map((r) => (
              <li key={r.id}>
                <Link
                  className="flex justify-between p-4"
                  href={`/account/orders/${encodeURIComponent(r.order_number)}?return_id=${r.id}#return-${r.id}`}
                >
                  <bdi>{r.reference}</bdi>
                  <span>{r.status.label}</span>
                </Link>
              </li>
            ))}
          </ul>
          {data.meta && data.meta.last_page > 1 && (
            <nav
              aria-label={t("pagination")}
              className="flex items-center gap-3"
            >
              {data.meta.current_page > 1 && (
                <Link href={href(filter, data.meta.current_page - 1)}>{t("previous")}</Link>
              )}
              {t("page", {
                page: data.meta.current_page,
                pages: data.meta.last_page,
              })}
              {data.meta.current_page < data.meta.last_page && (
                <Link href={href(filter, data.meta.current_page + 1)}>{t("next")}</Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
