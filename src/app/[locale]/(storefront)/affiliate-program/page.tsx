import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { SafeHtml } from "@/components/ui/safe-html";
import { getLocalizedAlternates } from "@/lib/seo/alternates";
import { getAffiliateProgram } from "@/features/affiliate-program/server/affiliate-program-boundary";
import { getAffiliateTerms } from "@/features/affiliate-program/server/affiliate-terms";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { ProgrammeExperience } from "@/features/affiliate-program/components/programme-experience";
import { ApiError } from "@/lib/api/api-error";
import { Link } from "@/i18n/navigation";
import styles from "@/features/static-pages/components/static-page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "AffiliateProgram" });
  return { title: t("title"), description: t("description"), alternates: await getLocalizedAlternates(locale, "/affiliate-program") };
}

export default async function AffiliateProgramPage() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "AffiliateProgram" });
  let data;
  try {
    data = await Promise.all([getAffiliateProgram(locale), getCurrentUser(locale)]);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    return <Container className="main-content-spacing"><h1 className="text-h1 font-bold">{t("title")}</h1><p className="my-6">{t("feedback.unauthorized")}</p><Link href="/login?returnTo=/affiliate-program" className="underline">{t("login")}</Link></Container>;
  }
  const [{ programme }, user] = data;
  const terms = await getAffiliateTerms(programme, locale);
  const profile = user ? { name: `${user.firstName} ${user.lastName}`.trim(), phone: user.phone ?? "", email: user.email ?? "" } : null;
  return <Container className="main-content-spacing space-y-8">
    <header className="space-y-5">
      <Breadcrumbs label={t("breadcrumbs")} items={[{ href: "/", label: t("home") }, { label: t("title") }]} />
      <h1 className="text-h1 font-bold">{t("title")}</h1>
      <p className="type-body text-gray-600">{t("description")}</p>
      <p>{t("discount", { percent: programme.discountPercent })}</p>
    </header>
    {terms && <section id="affiliate-terms" aria-labelledby="affiliate-terms-title" className="scroll-mt-8 rounded-lg border border-border p-5 sm:p-8">
      <h2 id="affiliate-terms-title" className="mb-5 text-h3 font-bold">{terms.title}</h2>
      <SafeHtml html={terms.contentHtml} policy="static-page" className={styles.content} />
    </section>}
    <ProgrammeExperience programme={programme} profile={profile} termsReady={Boolean(terms)} />
  </Container>;
}
