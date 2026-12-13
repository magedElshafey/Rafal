import type { Locale } from "next-intl";

import { mapCategoriesResponseDto } from "@/features/categories/api/category-mapper";
import type {
  CategoriesResponseDto,
  PaginatedCategories,
} from "@/features/categories/types";
import { createClientApi } from "@/lib/api/client-api";
import { getStoreRoute } from "@/i18n/routing";

type GetCategoriesPageOptions = {
  locale: Locale;
  page: number;
  scoped: boolean;
  signal?: AbortSignal;
};

export async function getCategoriesPageClient({
  locale,
  page,
  scoped,
  signal,
}: GetCategoriesPageOptions): Promise<PaginatedCategories> {
  const response = await createClientApi(locale, scoped ? getStoreRoute(locale).country : undefined).request<CategoriesResponseDto>(
    {
      path: "/categories",
      query: undefined,
      signal,
    },
  );
  void page;

  return mapCategoriesResponseDto(response);
}
