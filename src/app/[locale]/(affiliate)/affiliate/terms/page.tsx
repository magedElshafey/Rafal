import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SafeHtml } from "@/components/ui/safe-html";
import { getAffiliateTermsDto } from "@/features/affiliate-panel/api/affiliate-panel-api.server";
import { mapAffiliateTerms } from "@/features/affiliate-panel/api/parse-affiliate-panel-dto";
import { AffiliateShell } from "@/features/affiliate-panel/components/affiliate-shell";
import { TermsConsentForm } from "@/features/affiliate-panel/components/terms-consent-form";
import {
  enforceAffiliateStep,
  requireAffiliate,
} from "@/features/affiliate-panel/server/affiliate-boundary";
import { getAffiliateAccessToken } from "@/features/affiliate-panel/server/affiliate-session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.terms");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function AffiliateTermsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  enforceAffiliateStep(locale, affiliate.nextStep, "accept_terms");
  const token = await getAffiliateAccessToken();
  const response = token ? await getAffiliateTermsDto(locale, token) : null;
  const terms = response?.data?.content.trim() ? mapAffiliateTerms(response.data) : null;
  const t = await getTranslations("AffiliatePanel");

  return (
    <AffiliateShell affiliate={affiliate} locale={locale}>
      <section className="mx-auto max-w-3xl rounded-lg border border-border bg-background p-5 shadow-sm sm:p-8">
        <h1 className="text-h2 font-bold">{terms?.title ?? t("terms.title")}</h1>
        {terms ? (
          <>
            <SafeHtml className="mt-6 space-y-4 type-body-lg text-gray-800 [&_a]:underline [&_li]:ms-5 [&_ol]:list-decimal [&_ul]:list-disc" html={terms.content} policy="static-page" />
            <TermsConsentForm
              key={terms.pageId}
              locale={locale}
              pageId={terms.pageId}
              copy={{
                consent: t("terms.consent"),
                required: t("terms.required"),
                reviewRequired: t("terms.reviewRequired"),
                review: t("terms.review"),
                submit: t("terms.submit"),
                submitting: t("terms.submitting"),
                unavailable: t("errors.unavailable"),
              }}
            />
          </>
        ) : (
          <p className="mt-4 rounded-md bg-gold-50 p-4 type-body text-gray-700" role="status">{t("terms.unavailable")}</p>
        )}
      </section>
    </AffiliateShell>
  );
}
