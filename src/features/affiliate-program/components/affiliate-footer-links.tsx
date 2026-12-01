import { getLocale, getTranslations } from "next-intl/server";
import FooterLinksColumn, { type FooterLinkItem } from "@/components/shell/storefront/footer/footer-links/FooterLinksColumn";
import { getAffiliateProgram } from "../server/affiliate-program-boundary";

export async function AffiliateFooterLinks({ title, links }: { title: string; links: readonly FooterLinkItem[] }) {
  let visible = false;
  try { visible = (await getAffiliateProgram(await getLocale())).programme.showJoinLink === true; } catch { /* Optional navigation must not fail the layout. */ }
  const t = await getTranslations("AffiliateProgram");
  return <FooterLinksColumn id="footer-quick-links" title={title} links={visible ? [...links, { href: "/affiliate-program", label: t("footerLabel") }] : links} />;
}
