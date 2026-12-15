import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
export async function PartialReturnEntry({ order }: { order: string }) {
  const t = await getTranslations("Account.partialReturns");
  return (
    <Link
      className="inline-flex min-h-11 items-center rounded-md border px-5 type-body-sm"
      href={`/account/orders/${encodeURIComponent(order)}/returns/new`}
    >
      {t("requestReturn")}
    </Link>
  );
}
