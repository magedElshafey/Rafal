import { isListingPriceRangeValid } from "./listing-price-range";
import {
  catalogueListingSortValues,
  type CatalogueListingSort,
  type CatalogueProductFilters,
} from "@/features/products/types/product-listing.types";

export const defaultCatalogueListingSort: CatalogueListingSort = "relevance";

export type CatalogueListingSearchState = {
  filters: CatalogueProductFilters;
  search?: string;
  sort: CatalogueListingSort;
};

export type CatalogueListingSearchUpdate = Partial<CatalogueProductFilters> & {
  sort?: CatalogueListingSort;
};

export function parseCataloguePriceRange(min: string, max: string) {
  const parse = (raw: string) => raw.trim() === "" ? undefined : Number(raw);
  const minPrice = parse(min);
  const maxPrice = parse(max);
  if ([min, max].some(value => value.trim() && !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))) return null;
  if ([minPrice, maxPrice].some(value => value !== undefined && !Number.isFinite(value))) return null;
  const range = { minPrice, maxPrice };
  return isListingPriceRangeValid(range) ? range : null;
}

export function normalizeProductSearchQuery(
  value: string | null | undefined,
): string | undefined {
  const search = value?.trim().replace(/\s+/g, " ");
  return search || undefined;
}

export function parseCatalogueListingSearchParams(
  searchParams: URLSearchParams,
): CatalogueListingSearchState {
  const rawSort = searchParams.get("sort");
  const sort =
    catalogueListingSortValues.find((value) => value === rawSort) ??
    defaultCatalogueListingSort;

  return {
    filters: {
      ...parseCataloguePriceRange(searchParams.get("min_price") ?? "", searchParams.get("max_price") ?? ""),
      newArrival: searchParams.get("new_arrival") === "true",
      onDiscount: searchParams.get("on_discount") === "true",
      personalizable: searchParams.get("personalizable") === "true",
      subcategory: searchParams.get("subcategory")?.trim() || undefined,
    },
    search: normalizeProductSearchQuery(searchParams.get("search")),
    sort,
  };
}

export function updateCatalogueListingSearchParams(
  current: URLSearchParams,
  update: CatalogueListingSearchUpdate,
): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete("page");

  if (update.sort !== undefined) {
    if (update.sort === defaultCatalogueListingSort) next.delete("sort");
    else next.set("sort", update.sort);
  }

  const filterKeys: Array<keyof CatalogueProductFilters> = [
    "minPrice",
    "maxPrice",
    "onDiscount",
    "personalizable",
    "newArrival",
    "subcategory",
  ];
  const queryKeys: Record<keyof CatalogueProductFilters, string> = {
    maxPrice: "max_price",
    minPrice: "min_price",
    newArrival: "new_arrival",
    onDiscount: "on_discount",
    personalizable: "personalizable",
    subcategory: "subcategory",
  };

  for (const key of filterKeys) {
    if (!(key in update)) continue;
    const value = update[key];
    const queryKey = queryKeys[key];

    if (
      value === undefined ||
      value === false ||
      value === "" ||
      (typeof value === "number" && (!Number.isFinite(value) || value < 0))
    ) {
      next.delete(queryKey);
    } else {
      next.set(queryKey, String(value));
    }
  }

  return next;
}

export function toUrlSearchParams(
  rawSearchParams: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(rawSearchParams)) {
    if (typeof value === "string") searchParams.set(key, value);
    else value?.forEach((item) => searchParams.append(key, item));
  }

  return searchParams;
}
