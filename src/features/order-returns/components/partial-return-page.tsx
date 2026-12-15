import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import {
  failureStatus,
  readReturnContext,
  readReturnHistory,
} from "../server/partial-returns.server";
import { PartialReturnForm } from "./partial-return-form";

export async function PartialReturnPage({
  order,
  guest = false,
  returnId,
}: {
  order: string;
  guest?: boolean;
  returnId?: number;
}) {
  if (guest) notFound();
  const locale = await getLocale(),
    t = await getTranslations("Account.partialReturns");
  const base = "/account/orders/" + encodeURIComponent(order);
  const unavailable = (error: unknown) => {
    if ([400, 401, 403, 404].includes(failureStatus(error))) notFound();
    return null;
  };
  if (returnId === undefined) {
    const eligibility = await readReturnContext(locale, order).catch(
      unavailable,
    );
    if (eligibility)
      return (
        <PartialReturnForm
          key={locale + order}
          initial={eligibility}
          order={order}
        />
      );
  } else {
    const records = await readReturnHistory(locale, order).catch(unavailable);
    if (records) {
      const record = records.find((r) => r.id === returnId);
      if (!record) notFound();
      return (
        <section className="space-y-6 rounded-lg border border-gray-200 bg-gray-0 px-5 py-12 text-center sm:px-10">
          <div
            aria-hidden
            className="mx-auto grid size-16 place-items-center rounded-full bg-success/10 text-success"
          >
            ✓
          </div>
          <h1 className="text-h2 font-bold">{t("submitted")}</h1>
          <bdi className="text-gold-600">{record.reference}</bdi>
          <p className="type-body-sm text-gray-600">{t("estimateNotice")}</p>
          <div className="mx-auto max-w-lg space-y-3 rounded-lg bg-gray-50 p-5 text-start">
            {record.items?.map((item) => (
              <p key={item.order_item_id}>
                {item.product_name} × {item.qty_requested}
              </p>
            ))}
            {record.estimated_amount != null && (
              <p className="flex justify-between font-bold">
                {t("estimated")} <bdi>{record.estimated_amount}</bdi>
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link className="rounded-md border px-5 py-3" href={base}>
              {t("viewOrder")}
            </Link>
            <Link
              href="/"
              className="rounded-md bg-gray-1000 px-5 py-3 text-gray-0"
            >
              {t("continueShopping")}
            </Link>
          </div>
        </section>
      );
    }
  }
  return (
    <section role="status">
      <p>
        {t(
          returnId === undefined ? "serviceUnavailable" : "receiptUnavailable",
        )}
      </p>
      <Link href={base}>{t("viewOrder")}</Link>
    </section>
  );
}
