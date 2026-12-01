import "server-only";
import type { Locale } from "next-intl";
import type { AffiliateProgram } from "../types/affiliate-program.types";
import { getStaticPageBySlugForRequest } from "@/features/static-pages/api/get-static-page";

export async function getAffiliateTerms(programme: AffiliateProgram, locale: Locale) {
  if (!programme.termsPage) return null;
  try {
    const page = await getStaticPageBySlugForRequest(programme.termsPage.slug, locale);
    return page?.id === programme.termsPage.id && page.hasMeaningfulContent ? page : null;
  } catch { return null; }
}
