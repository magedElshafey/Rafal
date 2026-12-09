import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api/api-error";
import { Link } from "@/i18n/navigation";
import { readCustomerReturn, readReturnContext } from "../server/partial-returns.server";
import { PartialReturnForm } from "./partial-return-form";

export async function PartialReturnPage({ order, guest = false, returnId }: { order: string; guest?: boolean; returnId?: number }) {
  const locale = await getLocale(), t = await getTranslations("Account.partialReturns");
  const basePath = `${guest ? "" : "/account"}/orders/${encodeURIComponent(order)}/returns`;
  const result = await (async () => {
    try {
      const context = await readReturnContext(locale, order);
      const record = returnId === undefined ? null : await readCustomerReturn(locale, order, returnId);
      if (record?.contract_kind === "partial_returns_v1" && (record.order_id !== context.order_id || record.lines.some(l => !context.lines.some(h => h.order_line_id === l.order_line_id)))) throw new Error("Return identity mismatch");
      return { context, record };
    } catch (error) {
      if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status)) notFound();
      return null;
    }
  })();
  if (!result) return <section className="space-y-4 rounded-lg border border-gray-200 bg-gray-0 p-6"><h1 className="text-h2 font-bold text-gray-1000">{t("unavailable")}</h1><p>{t(returnId ? "receiptUnavailable" : "serviceUnavailable")}</p><Link href={returnId ? `${basePath}/${returnId}/submitted` : `${basePath}/new`} className="underline">{t("retry")}</Link></section>;
  const { context, record } = result;
    if (!record) return <PartialReturnForm key={`${locale}:${order}`} initial={context} basePath={basePath} />;
    if (record.contract_kind === "legacy_return_v0") return <p className="rounded-lg border border-gray-200 bg-gray-0 p-6">{t("legacy")}</p>;
    const money = new Intl.NumberFormat(locale, { style: "currency", currency: record.currency });
    return <section className="rounded-lg border border-gray-200 bg-gray-0 px-5 py-12 text-center sm:px-10">
      <div aria-hidden className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-success/10 text-success text-3xl">✓</div>
      <h1 className="text-h2 font-bold text-gray-1000">{t("submitted")}</h1><p className="mt-3 type-body-sm text-gold-600"><bdi>{record.reference}</bdi></p>
      <p className="mx-auto mt-5 max-w-xl type-body-sm text-gray-600">{context.policy.review_business_days !== null ? t("reviewDays", { days: context.policy.review_business_days }) : t("reviewPending")} {t("estimateNotice")}</p>
      <div className="mx-auto my-6 max-w-lg space-y-3 rounded-lg bg-gray-50 p-5 text-start type-body-sm">
        {record.lines.map(l => <p key={l.order_line_id}>{context.lines.find(h => h.order_line_id === l.order_line_id)!.name} × {l.requested_quantity}</p>)}
        <p>{t("method")}: {record.submission_estimate.method.kind === "bank_transfer" ? t("bankTransfer") : record.submission_estimate.method.provider_label ?? t("originalPayment")} <bdi>{record.submission_estimate.method.masked_destination}</bdi></p>
        <p className="flex justify-between gap-3 font-bold"><span>{t("estimated")}</span><bdi>{money.format(Number(record.submission_estimate.amount))}</bdi></p>
      </div>
      <div className="flex flex-wrap justify-center gap-3"><Link href={guest ? "/track-order" : `/account/orders/${encodeURIComponent(order)}`} className="rounded-md bg-gray-1000 px-5 py-3 text-gray-0">{t("viewOrder")}</Link><Link href="/" className="rounded-md border border-gray-1000 px-5 py-3">{t("continueShopping")}</Link></div>
    </section>;
}
