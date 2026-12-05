"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function AffiliateError({ reset }: { reset: () => void }) {
  const t = useTranslations("AffiliatePanel.reads");
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-8">
      <p role="alert">{t("unavailable")}</p>
      <Button onClick={reset}>{t("retry")}</Button>
    </main>
  );
}
