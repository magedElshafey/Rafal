import type { Language, StoreLocale } from "./routing";

declare module "next-intl" {
  interface AppConfig {
    Locale: StoreLocale | Language;
  }
}
