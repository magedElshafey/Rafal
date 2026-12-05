import { getTranslations } from "next-intl/server";

export default async function AffiliateLoading() {
  const t = await getTranslations("AffiliatePanel.reads");
  return <main className="mx-auto max-w-6xl px-4 py-8"><p role="status">{t("loading")}</p></main>;
}
