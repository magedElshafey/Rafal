import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { AffiliatePayouts } from "../api/parse-affiliate-payouts";
import { payoutMinorUnits } from "../utils/affiliate-payout-validation";
import { AffiliatePayoutForm } from "./affiliate-payout-form";

export async function AffiliatePayoutHistory({ locale, affiliateId, data, error }: {
  locale: Locale;
  affiliateId: number;
  data?: AffiliatePayouts;
  error?: "restricted" | "unavailable";
}) {
  const t = await getTranslations({ locale, namespace: "AffiliatePanel" });
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: data?.currency.code ?? "SAR",
    minimumFractionDigits: data?.currency.decimals ?? 2, maximumFractionDigits: data?.currency.decimals ?? 2 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Riyadh" });
  const money = (value: string) => currency.format(value as `${number}`);
  const eligible = data && data.canRequestPayout && payoutMinorUnits(data.availableBalance, data.currency.decimals) > BigInt(0)
    && !data.payouts.some(({ status }) => status === "pending");

  return (
    <div className="space-y-6">
      <h1 className="text-h2 font-bold">{t("payouts.title")}</h1>
      {error ? <p role="alert" className="rounded-md bg-gold-50 p-4">{t(`reads.${error}`)}</p> : null}
      {data ? (
          <dl className="grid gap-4 rounded-lg border border-border bg-background p-4 sm:grid-cols-2 sm:p-6">
            <div><dt>{t("payouts.available")}</dt><dd className="break-words font-bold"><bdi>{money(data.availableBalance)}</bdi></dd></div>
            <div><dt>{t("payouts.minimum")}</dt><dd className="break-words font-bold"><bdi>{money(data.minPayout)}</bdi></dd></div>
            <div><dt>{t("payouts.eligibility")}</dt><dd>{t(eligible ? "payouts.eligible" : "payouts.ineligible")}</dd></div>
            {data.bankDetails ? (
              <div className="min-w-0">
                <dt>{t("payouts.savedDetails")}</dt>
                <dd className="break-words">{data.bankDetails.beneficiaryName} <bdi>{data.bankDetails.ibanMasked}</bdi></dd>
              </div>
            ) : null}
          </dl>
      ) : null}
      {/* Keep the current account's form mounted if refreshed payout data is unavailable. */}
      <AffiliatePayoutForm key={affiliateId} affiliateId={affiliateId} eligible={Boolean(eligible)} decimals={data?.currency.decimals ?? 2}
        available={data?.availableBalance} minimum={data?.minPayout ?? "0.00"} beneficiary={data?.bankDetails?.beneficiaryName ?? ""}
        knownIds={data?.payouts.map(({ id }) => id) ?? []} />
      {data ? (
          <section className="space-y-3" aria-labelledby="affiliate-payout-history">
            <h2 id="affiliate-payout-history" className="text-h3">{t("payouts.history")}</h2>
            {data.payouts.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {data.payouts.map((payout) => (
                  <li key={payout.id} className="min-w-0 space-y-3 rounded-lg border border-border bg-background p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="break-all text-h4 font-bold"><bdi>{new Intl.NumberFormat(locale, {
                        style: "currency", currency: payout.currency.code,
                        minimumFractionDigits: payout.currency.decimals, maximumFractionDigits: payout.currency.decimals,
                      }).format(payout.amount as `${number}`)}</bdi></h3>
                      <p className="break-words type-body font-bold text-gold-900">{payout.statusLabel}</p>
                    </div>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div><dt>{t("payouts.requestedAt")}</dt><dd><time dateTime={payout.createdAt}>{date.format(new Date(payout.createdAt))}</time></dd></div>
                      <div className="min-w-0"><dt>{t("payouts.beneficiary")}</dt><dd className="break-words">{payout.beneficiaryName} <bdi>{payout.ibanMasked}</bdi></dd></div>
                      {payout.transferReference ? <div className="min-w-0"><dt>{t("payouts.transferReference")}</dt><dd className="break-words"><bdi>{payout.transferReference}</bdi></dd></div> : null}
                      {payout.transferredAt ? <div><dt>{t("payouts.transferredAt")}</dt><dd><time dateTime={payout.transferredAt}>{date.format(new Date(payout.transferredAt))}</time></dd></div> : null}
                      {payout.rejectionReason ? <div className="min-w-0 sm:col-span-2"><dt>{t("payouts.rejectionReason")}</dt><dd className="break-words">{payout.rejectionReason}</dd></div> : null}
                    </dl>
                  </li>
                ))}
              </ul>
            ) : <p role="status" className="rounded-lg border border-border bg-background p-4">{t("payouts.empty")}</p>}
          </section>
      ) : null}
    </div>
  );
}
