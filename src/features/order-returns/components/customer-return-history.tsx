import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { readReturnHistory } from "../server/partial-returns.server";
import { ReturnHistoryView } from "./return-history-view";

export async function CustomerReturnHistory({
  locale,
  order,
  focusId,
}: {
  locale: Locale;
  order: string;
  focusId?: number;
}) {
  const t = await getTranslations("Account.returnTracking");
  const data = await readReturnHistory(locale, order).catch(() => null);
  if (!data)
    return (
      <section id="returns" className="rounded-lg border border-gray-200 p-5">
        <p role="status">{t("loadFailed")}</p>
        <Link
          href={`/account/orders/${encodeURIComponent(order)}`}
          className="underline"
        >
          {t("refresh")}
        </Link>
      </section>
    );
  return (
    <ReturnHistoryView
      key={JSON.stringify([locale, order, focusId, data])}
      order={order}
      initial={data}
      focusId={focusId}
    />
  );
}
