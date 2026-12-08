import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { locale as getRootLocale } from "next/root-params";

import { getStoreRoute, routing, type Language } from "./routing";

const messageLoaders = {
  ar: async () => {
    const [affiliatePanel, affiliateProgram, account, common, contentPages, home, metadata] = await Promise.all([
      import("../messages/ar/affiliate-panel.json"),
      import("../messages/ar/affiliate-program.json"),
      import("../messages/ar/account.json"),
      import("../messages/ar/common.json"),
      import("../messages/ar/content-pages.json"),
      import("../messages/ar/home.json"),
      import("../messages/ar/metadata.json"),
    ]);

    return {
      AffiliatePanel: affiliatePanel.default,
      AffiliateProgram: affiliateProgram.default,
      Account: account.default,
      Common: common.default,
      ContentPages: contentPages.default,
      Home: home.default,
      Metadata: metadata.default,
    };
  },

  en: async () => {
    const [affiliatePanel, affiliateProgram, account, common, contentPages, home, metadata] = await Promise.all([
      import("../messages/en/affiliate-panel.json"),
      import("../messages/en/affiliate-program.json"),
      import("../messages/en/account.json"),
      import("../messages/en/common.json"),
      import("../messages/en/content-pages.json"),
      import("../messages/en/home.json"),
      import("../messages/en/metadata.json"),
    ]);

    return {
      AffiliatePanel: affiliatePanel.default,
      AffiliateProgram: affiliateProgram.default,
      Account: account.default,
      Common: common.default,
      ContentPages: contentPages.default,
      Home: home.default,
      Metadata: metadata.default,
    };
  },
} satisfies Record<
  Language,
  () => Promise<Record<string, unknown>>
>;

export default getRequestConfig(async ({ locale }) => {
  const requested = locale ?? (await getRootLocale());

  const resolvedLocale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale: resolvedLocale,
    messages: await messageLoaders[getStoreRoute(resolvedLocale).language](),
  };
});
