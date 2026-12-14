import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";

import AppLogo from "@/components/shared/AppLogo";
import { AuthCard } from "@/components/shell/auth/AuthCard";
import { AffiliateLoginForm } from "@/features/affiliate-panel/components/affiliate-login-form";
import { readAffiliateSession } from "@/features/affiliate-panel/server/affiliate-boundary";
import { affiliateStepPath } from "@/features/affiliate-panel/utils/affiliate-next-step";
import { redirect } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AffiliatePanel.login");
  return { title: t("title"), robots: { index: false, follow: false } };
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AffiliateLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const state = first(query.state);
  // A panel endpoint can reject a token that /me still recognizes.
  if (state !== "panel-session-rejected") {
    const session = await readAffiliateSession(locale);
    if (session.state === "authenticated") {
      redirect({ href: affiliateStepPath(session.affiliate.nextStep), locale });
    }
  }

  const t = await getTranslations("AffiliatePanel");
  const notice =
    state === "session-expired" || state === "authentication-required" || state === "panel-session-rejected"
      ? t("login.sessionRequired")
      : state === "local-logout"
        ? t("login.localLogout")
        : state === "logged-out"
          ? t("login.loggedOut")
          : undefined;

  return (
    <main className="min-h-dvh bg-gold-50 px-4 py-8 sm:flex sm:justify-center sm:px-6 sm:pt-[var(--auth-card-block-offset)]">
      <AuthCard>
        <div className="flex flex-col pt-6 sm:pt-10">
          <div className="mb-8 text-center">
            <AppLogo aria-label={t("brandHome")} className="text-2xl tracking-[3px]" />
          </div>
          <header className="mb-7 text-center">
            <p className="mb-2 type-label text-gold-700">{t("panelName")}</p>
            <h1 className="text-h2 font-bold">{t("login.title")}</h1>
            <p className="mt-2 type-body text-gray-600">{t("login.description")}</p>
          </header>
          {notice ? <p role="status" className="mb-5 rounded-md bg-gold-50 p-3 type-body-sm text-gray-700">{notice}</p> : null}
          <AffiliateLoginForm
            locale={locale}
            copy={{
              email: t("login.email"),
              password: t("login.password"),
              showPassword: t("passwordVisibility.show"),
              hidePassword: t("passwordVisibility.hide"),
              submit: t("login.submit"),
              submitting: t("login.submitting"),
              required: t("errors.required"),
              invalidEmail: t("errors.invalidEmail"),
              invalidCredentials: t("errors.invalidCredentials"),
              rateLimited: t("errors.rateLimited"),
              unavailable: t("errors.unavailable"),
            }}
          />
          <p className="mt-6 text-center type-body-sm text-gray-600">{t("login.forgotPassword")}</p>
        </div>
      </AuthCard>
    </main>
  );
}
