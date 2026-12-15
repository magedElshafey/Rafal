import { useTranslations } from "next-intl";
import type { parseReturnAggregate } from "../api/partial-return-dto";

export function ReturnOrderLabel({
  summary,
  label,
}: {
  label?: string | null;
  summary?: ReturnType<typeof parseReturnAggregate>;
}) {
  const t = useTranslations("Account.returnTracking");
  const value =
    label === undefined
      ? summary?.label
      : label === "in_progress"
        ? "processing"
        : label === "partially_returned"
          ? "partial"
          : label === "fully_returned"
            ? "full"
            : null;
  return value && value !== "none" ? (
    <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 type-caption text-gray-700">
      {t(`labels.${value}`)}
    </span>
  ) : null;
}
