import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { headerActionItems } from "@/components/shell/storefront/navigation-config";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { CartNavigationLink } from "@/features/cart/components/cart-navigation-link";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { getStoreRoute } from "@/i18n/routing";
import { isCatalogueRoute } from "@/lib/catalogue-scope";
import { getLocale, getTranslations } from "next-intl/server";

const actionLinkClassName =
  "inline-flex size-8 md:size-11 items-center justify-center rounded-full text-foreground transition-colors hover:text-gold-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const HeaderActions = async () => {
  const locale = await getLocale();
  const country = getStoreRoute(locale).country;
  const [t, currentUser] = await Promise.all([
    getTranslations("Common.nav"),
    getCurrentUser(),
  ]);

  if (!currentUser) {
    return (
      <nav aria-label={t("user_navigation")}>
        <ul className="flex items-center gap-1 sm:gap-2">
          <li className="hidden md:list-item">
            <CartNavigationLink className={actionLinkClassName} />
          </li>
          <li>
            <Link href="/login" className="font-medium text-primary">
              {t("login")}
            </Link>
          </li>
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={t("user_navigation")}>
      <ul className="flex items-center gap-1 sm:gap-2">
        {headerActionItems.filter(item => country === "SA" || isCatalogueRoute(item.href)).map((item) => {
          const Icon = item.icon;
          const movesToMobileNavigation =
            item.key === "cart" || item.key === "wishlist";

          return (
            <li
              key={item.href}
              className={cn(movesToMobileNavigation && "hidden md:list-item")}
            >
              {item.key === "notifications" ? (
                <NotificationBell key={locale + currentUser.id} scope={{locale, customer: currentUser.id}} className={actionLinkClassName} />
              ) : item.key === "cart" ? (
                <CartNavigationLink className={actionLinkClassName} />
              ) : (
                <Link
                  href={item.href}
                  aria-label={t(item.key)}
                  className={actionLinkClassName}
                >
                  <Icon aria-hidden="true" />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default HeaderActions;
