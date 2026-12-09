import { useTranslations } from "next-intl";
import type { parseReturnAggregate } from "../api/partial-return-dto";

export function ReturnOrderLabel({ summary }: { summary?: ReturnType<typeof parseReturnAggregate> }) {
  const t = useTranslations("Account.returnTracking");
  return summary && summary.label !== "none" ? <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 type-caption text-gray-700">{t(`labels.${summary.label}`)}</span> : null;
}
