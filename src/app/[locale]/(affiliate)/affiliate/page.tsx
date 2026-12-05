import type { Locale } from "next-intl";

import {
  affiliateStepPath,
} from "@/features/affiliate-panel/utils/affiliate-next-step";
import { readAffiliateSession } from "@/features/affiliate-panel/server/affiliate-boundary";
import { redirect } from "@/i18n/navigation";

export default async function AffiliateIndexPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const session = await readAffiliateSession(locale);
  redirect({
    href:
      session.state === "authenticated"
        ? affiliateStepPath(session.affiliate.nextStep)
        : "/affiliate/login",
    locale,
  });
}
