import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import type { parseAffiliateCode } from "../api/parse-affiliate-panel-data";
import { AffiliateCodeActions } from "./affiliate-code-actions";

export async function AffiliateCode({ locale, data, error }: {
  locale: Locale;
  data?: ReturnType<typeof parseAffiliateCode>;
  error?: "restricted" | "unavailable";
}) {
  const t = await getTranslations({ locale, namespace: "AffiliatePanel" });
  return (
    <section className="space-y-5 rounded-lg border border-border bg-background p-4 sm:p-6">
      <h1 className="text-h2 font-bold">{t("code.title")}</h1>
      {error ? <p role="alert">{t(`reads.${error}`)}</p> : null}
      {data ? (
        <>
          <p className="type-body font-bold">{t(data.active ? "code.active" : "code.inactive")}</p>
          {!data.active && data.inactiveReason ? <p className="break-words type-body">{data.inactiveReason}</p> : null}
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="type-body text-gray-700">{t("code.label")}</dt>
              <dd className="mt-1 break-words text-h3 font-bold"><bdi>{data.code}</bdi></dd>
            </div>
            <div>
              <dt className="type-body text-gray-700">{t("code.discount")}</dt>
              <dd className="mt-1 text-h3 font-bold"><bdi>{t("code.percent", { value: data.discountPercent })}</bdi></dd>
            </div>
          </dl>
          <div className="space-y-2">
            <h2 className="text-h3">{t("code.message")}</h2>
            <p dir="auto" className="whitespace-pre-wrap break-words rounded-md bg-muted p-4">{data.message}</p>
          </div>
          {data.active ? (
            <>
              <AffiliateCodeActions key={JSON.stringify([data.code, data.message])} code={data.code} message={data.message} />
              {data.message ? (
                <div className="flex flex-wrap gap-2">
                  <a className={buttonVariants({ variant: "outline" })} href={`https://wa.me/?text=${encodeURIComponent(data.message)}`} target="_blank" rel="noopener noreferrer">{t("code.whatsapp")}</a>
                  <a className={buttonVariants({ variant: "outline" })} href={`https://x.com/intent/tweet?text=${encodeURIComponent(data.message)}`} target="_blank" rel="noopener noreferrer">{t("code.x")}</a>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
