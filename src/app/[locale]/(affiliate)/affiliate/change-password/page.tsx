import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import AppLogo from "@/components/shared/AppLogo";
import { AuthCard } from "@/components/shell/auth/AuthCard";
import { ChangePasswordForm } from "@/features/affiliate-panel/components/change-password-form";
import {
  enforceAffiliateStep,
  requireAffiliate,
} from "@/features/affiliate-panel/server/affiliate-boundary";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.changePassword");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function AffiliateChangePasswordPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  enforceAffiliateStep(locale, affiliate.nextStep, "change_password");
  const t = await getTranslations("AffiliatePanel");

  return (
    <main className="min-h-dvh bg-gold-50 px-4 py-8 sm:flex sm:justify-center sm:px-6 sm:pt-[var(--auth-card-block-offset)]">
      <AuthCard>
        <div className="flex flex-col pt-6 sm:pt-10">
          <div className="mb-8 text-center"><AppLogo aria-label={t("brandHome")} /></div>
          <header className="mb-7 text-center">
            <h1 className="text-h2 font-bold">{t("changePassword.title")}</h1>
            <p className="mt-2 type-body text-gray-600">{t("changePassword.description")}</p>
          </header>
          <ChangePasswordForm
            locale={locale}
            copy={{
              password: t("changePassword.password"),
              confirmation: t("changePassword.confirmation"),
              rules: t("changePassword.rules"),
              mismatch: t("changePassword.mismatch"),
              submit: t("changePassword.submit"),
              submitting: t("changePassword.submitting"),
              unavailable: t("errors.unavailable"),
              sessionExpired: t("login.sessionRequired"),
            }}
          />
        </div>
      </AuthCard>
    </main>
  );
}
