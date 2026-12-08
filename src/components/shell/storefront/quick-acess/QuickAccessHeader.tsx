import type { Locale } from "next-intl";

import { StorefrontLocationController } from "@/components/shell/storefront/quick-acess/StorefrontLocationController";
import { Container } from "@/components/ui/container";
import { LocaleSwitcher } from "@/components/shared/locale-switcher";
import type { LocationControllerCopy } from "@/features/location/components/LocationController";
import type { City } from "@/features/location/types";
import type { ReactNode } from "react";
import {
  SearchController,
  type SearchControllerCopy,
} from "@/features/search/components/SearchController";

type QuickAccessHeaderProps = {
  initialCity: City | null;
  locale: Locale;
  locationCopy: LocationControllerCopy;
  searchCopy: SearchControllerCopy;
  locationControl?: ReactNode;
  hideSearch?: boolean;
};

function QuickAccessHeader({
  initialCity,
  locale,
  locationCopy,
  searchCopy,
  locationControl,
  hideSearch,
}: QuickAccessHeaderProps) {
  return (
    <div className="bg-gray-50 py-3 border-b border-b-gray-200">
      <Container className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-0">
        <div className="flex w-full items-center md:w-auto">
          {locationControl ?? <StorefrontLocationController
            copy={locationCopy}
            locale={locale}
          />}
        </div>

        {!hideSearch && <div className="flex w-full items-center md:w-auto">
          <SearchController
            cityId={initialCity?.id ?? null}
            copy={searchCopy}
            locale={locale}
          />
        </div>}
        {hideSearch && <LocaleSwitcher />}
      </Container>
    </div>
  );
}

export default QuickAccessHeader;
export type { QuickAccessHeaderProps };
