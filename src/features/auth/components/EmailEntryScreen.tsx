import { getTranslations } from "next-intl/server";

import AppLogo from "@/components/shared/AppLogo";
import type { Locale } from "next-intl";

import { EmailEntryForm } from "./EmailEntryForm";
import { getStoreDirectory, storeDirectoryEnabled } from "@/features/location/api/store-directory";
import { getStoreRoute } from "@/i18n/routing";

type EmailEntryScreenProps = {
  locale: Locale;
  notice?: string;
  returnTo: string;
};

export async function EmailEntryScreen({
  locale,
  notice,
  returnTo,
}: EmailEntryScreenProps) {
  const t = await getTranslations("Common.auth");
  const picker = await getTranslations("Common.storePicker");
  const { language } = getStoreRoute(locale);
  const countries = storeDirectoryEnabled
    ? (await getStoreDirectory(locale)).map((store) => ({ code: store.code, label: store.name[language] }))
    : [{ code: "SA" as const, label: "+966" }];

  return (
    <div className="flex flex-col pt-10">
      <div className="mb-10 text-center">
        <AppLogo
          aria-label={t("brandHome")}
          className="text-2xl tracking-[3px]"
        />
      </div>
      <header className="mb-8 text-center">
        <h1 className="text-2xl font-bold text-foreground">
          {t("phone.title")}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{t("phone.description")}</p>
      </header>

      {notice ? (
        <p role="status" className="mb-5 rounded-md bg-gold-50 p-3 type-body-sm text-gray-700">
          {notice}
        </p>
      ) : null}
      <EmailEntryForm
        countries={countries}
        countryLabel={picker("country")}
        locale={locale}
        returnTo={returnTo}
        copy={{
          label: t("phone.label"),
          placeholder: t("phone.placeholder"),
          submit: t("phone.continue"),
          submitting: t("phone.submitting"),
          invalidPhone: t("errors.invalidPhone"),
          rateLimited: t("errors.rateLimited"),
          unavailable: t("errors.serviceUnavailable"),
        }}
      />
    </div>
  );
}
