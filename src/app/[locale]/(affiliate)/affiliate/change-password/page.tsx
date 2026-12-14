import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import AppLogo from "@/components/shared/AppLogo";
import { AuthCard } from "@/components/shell/auth/AuthCard";
import { ChangePasswordForm } from "@/features/affiliate-panel/components/change-password-form";
import { AffiliateShell } from "@/features/affiliate-panel/components/affiliate-shell";
import {
  enforceAffiliateStep,
  requireAffiliate,
} from "@/features/affiliate-panel/server/affiliate-boundary";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.changePassword");
  return { title: t("normalTitle"), robots: { index: false, follow: false } };
}

export default async function AffiliateChangePasswordPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const affiliate = await requireAffiliate(locale);
  if (affiliate.nextStep === "accept_terms") enforceAffiliateStep(locale, affiliate.nextStep, null);
  const mode = affiliate.nextStep === "change_password" ? "mandatory" : "normal";
  const t = await getTranslations("AffiliatePanel");

  const content = (
      <AuthCard>
        <div className="flex flex-col pt-6 sm:pt-10">
          <div className="mb-8 text-center"><AppLogo aria-label={t("brandHome")} /></div>
          <header className="mb-7 text-center">
            <h1 className="text-h2 font-bold">{t(mode === "mandatory" ? "changePassword.title" : "changePassword.normalTitle")}</h1>
            <p className="mt-2 type-body text-gray-600">{t(mode === "mandatory" ? "changePassword.description" : "changePassword.normalDescription")}</p>
          </header>
          <ChangePasswordForm
            locale={locale}
            mode={mode}
            copy={{
              current: t("changePassword.current"),
              showPassword: t("passwordVisibility.show"),
              hidePassword: t("passwordVisibility.hide"),
              required: t("errors.required"),
              password: t("changePassword.password"),
              confirmation: t("changePassword.confirmation"),
              rules: t("changePassword.rules"),
              mismatch: t("changePassword.mismatch"),
              submit: t("changePassword.submit"),
              submitting: t("changePassword.submitting"),
              unavailable: t("errors.unavailable"),
              sessionExpired: t("login.sessionRequired"),
              invalidInput: t("changePassword.invalidInput"),
              rateLimited: t("changePassword.rateLimited"),
              success: t("changePassword.success"),
            }}
          />
        </div>
      </AuthCard>
  );

  if (mode === "normal") {
    return <AffiliateShell affiliate={affiliate} locale={locale}>
      <div className="mx-auto max-w-[var(--auth-card-width)]">{content}</div>
    </AffiliateShell>;
  }
  return <main className="min-h-dvh bg-gold-50 px-4 py-8 sm:flex sm:justify-center sm:px-6 sm:pt-[var(--auth-card-block-offset)]">
    {content}
  </main>;
}
