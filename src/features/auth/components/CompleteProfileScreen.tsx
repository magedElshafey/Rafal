import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";

import { CompleteProfileBack } from "./CompleteProfileBack";
import { CompleteProfileForm } from "./CompleteProfileForm";

type CompleteProfileScreenProps = { locale: Locale; returnTo: string };

export async function CompleteProfileScreen({
  locale,
  returnTo,
}: CompleteProfileScreenProps) {
  const t = await getTranslations("Common.auth");

  return (
    <div className="flex flex-col">
      <CompleteProfileBack label={t("backToPhone")} error={t("errors.serviceUnavailable")} returnTo={returnTo} />
      <header className="mt-5 mb-5 text-center">
        <h1 className="text-h2 font-bold text-gray-1000">
          {t("profile.title")}
        </h1>
        <p className="mt-1 type-body text-gray-600">
          {t("profile.description")}
        </p>
      </header>

      <CompleteProfileForm
        locale={locale}
        returnTo={returnTo}
        copy={{
          firstName: t("profile.firstName"),
          firstNamePlaceholder: t("profile.firstNamePlaceholder"),
          lastName: t("profile.lastName"),
          lastNamePlaceholder: t("profile.lastNamePlaceholder"),
          terms: t("profile.terms"),
          submit: t("profile.createAccount"),
          submitting: t("profile.submitting"),
          required: t("errors.required"),
          invalidField: t("errors.invalidField"),
          termsRequired: t("errors.termsRequired"),
          unavailable: t("errors.serviceUnavailable"),
          rateLimited: t("errors.rateLimited"),
        }}
      />
      <Link href="/" className="mt-4 self-center rounded-md type-body-sm text-gray-700 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {t("profile.continueShopping")}
      </Link>
    </div>
  );
}
