import AppLogo from "@/components/shared/AppLogo";
import HeaderActions from "@/components/shell/storefront/header/HeaderActions";
import ListLinks from "@/components/shell/storefront/header/PrimaryNavigation";

import { Container } from "@/components/ui/container";
import type { CategoryNavigationItem } from "@/features/categories/utils/category-navigation";
import { Suspense } from "react";
import { LocaleSwitcher } from "@/components/shared/locale-switcher";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";

const Header = async ({ categories, catalogueOnly = false }: { categories: Promise<CategoryNavigationItem[]>; catalogueOnly?: boolean }) => {
  const t = catalogueOnly ? await getTranslations("Common.nav") : null;
  return (
    <header className="bg-background">
      <Container className="relative flex min-h-16 items-center justify-between gap-4 py-3 md:min-h-20 md:py-4">
        <div className="shrink-0">
          <AppLogo />
        </div>

        {t && <Link href="/categories" className="type-body md:hidden">{t("categories")}</Link>}
        <Suspense fallback={<ListLinks categories={[]} catalogueOnly={catalogueOnly} />}>
          <ListLinks categories={categories} catalogueOnly={catalogueOnly} />
        </Suspense>

        <div className="shrink-0">
          {catalogueOnly ? <LocaleSwitcher /> : <HeaderActions />}
        </div>
      </Container>
    </header>
  );
};

export default Header;
