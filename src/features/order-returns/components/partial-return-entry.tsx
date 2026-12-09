import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { readReturnContext } from "../server/partial-returns.server";

export async function PartialReturnEntry({ locale, order }: { locale: Locale; order: string }) {
  const t = await getTranslations("Account.partialReturns");
  const context = await readReturnContext(locale, order).catch(() => null);
  if (context) {
    if (context.eligibility.can_create && context.financial_data_status === "available") return <Link href={`/account/orders/${encodeURIComponent(order)}/returns/new`} className="inline-flex min-h-11 items-center justify-center rounded-md border border-gray-1000 px-5 type-body-sm focus-visible:outline-2 focus-visible:outline-gold-500">{t("requestReturn")}</Link>;
    return <p className="type-body-sm text-gray-600">{t(context.eligibility.open_return_id ? "openReturn" : !context.eligibility.window_open ? "expired" : "unavailable")}</p>;
  }
  return null;
}
