"use client";

import {
  useCallback,
  useId,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { Locale } from "next-intl";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { FieldFeedback } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadMoreButton } from "@/components/ui/load-more-button";
import { RafalModal } from "@/components/ui/rafal-modal";
import { catalogueProductsQuery } from "@/features/products/api/catalogue-products-query";
import { getCatalogueProductsClient } from "@/features/products/api/get-catalogue-products.client";
import { ListingSortControl } from "@/features/products/components/listing/listing-sort";
import {
  ProductGrid,
  ProductGridSkeleton,
} from "@/features/products/components/listing/product-grid";
import type {
  CatalogueListingSort,
  CatalogueProductFilters,
  CatalogueSubcategoryOption,
  PaginatedListingProducts,
} from "@/features/products/types/product-listing.types";
import {
  parseCataloguePriceRange,
  type CatalogueListingSearchUpdate,
  updateCatalogueListingSearchParams,
} from "@/features/products/utils/catalogue-listing-search-params";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type CatalogueProductListingCopy = {
  badges: Record<"discount" | "new" | "personalization", string>;
  closeFilters: string;
  emptyDescription: string;
  emptyTitle: string;
  filterButton: string;
  loading: string;
  loadingMore: string;
  loadMore: string;
  nextPageError: string;
  filters: {
    additional: string;
    invalidPriceRange: string;
    applyPrice: string;
    clearPrice: string;
    resetFilters: string;
    maxPrice: string;
    minPrice: string;
    newArrival: string;
    onDiscount: string;
    personalizable: string;
    priceRange: string;
    all?: string;
    subcategories?: string;
  };
  rating: string;
  retry: string;
  reviews: string;
  sortLabel: string;
  sortOptions: Record<CatalogueListingSort, string>;
  unavailable: string;
};

type Props = {
  accountId: string | null;
  categoryId?: number;
  cityId: number | null;
  copy: CatalogueProductListingCopy;
  filters: CatalogueProductFilters;
  listing: PaginatedListingProducts;
  locale: Locale;
  search?: string;
  sort: CatalogueListingSort;
  subcategoryOptions?: readonly CatalogueSubcategoryOption[];
};

type CatalogueFiltersProps = {
  copy: CatalogueProductListingCopy["filters"];
  filters: CatalogueProductFilters;
  onChange: (updates: Partial<CatalogueProductFilters>) => void;
  onPriceChange: (
    updates: Pick<CatalogueProductFilters, "maxPrice" | "minPrice">,
  ) => void;
  priceDraftKey: string;
  subcategoryOptions?: readonly CatalogueSubcategoryOption[];
};

type PriceRangeFiltersProps = {
  copy: CatalogueProductListingCopy["filters"];
  onChange: (
    updates: Pick<CatalogueProductFilters, "maxPrice" | "minPrice">,
  ) => void;
};

function PriceRangeFilters({ copy, onChange }: PriceRangeFiltersProps) {
  const params = useSearchParams();
  const errorId = useId();
  const [minDraft, setMinDraft] = useState(params.get("min_price") ?? "");
  const [maxDraft, setMaxDraft] = useState(params.get("max_price") ?? "");
  const range = parseCataloguePriceRange(minDraft, maxDraft);
  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (range) onChange(range);
    }}>
      <fieldset>
        <legend className="text-h4 font-medium">{copy.priceRange}</legend>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[{ label: copy.minPrice, value: minDraft, set: setMinDraft },
            { label: copy.maxPrice, value: maxDraft, set: setMaxDraft }].map(({ label, value, set }) => (
            <input key={label} aria-label={label} aria-invalid={!range || undefined}
              aria-describedby={!range ? errorId : undefined}
              className={cn("h-11 min-w-0 rounded-md border border-border px-3 type-body focus-visible:ring-2 focus-visible:ring-ring", !range && "border-destructive")}
              inputMode="decimal" placeholder={label} value={value} onChange={event => set(event.target.value)} />
          ))}
        </div>
        {!range && <FieldFeedback id={errorId} role="alert">{copy.invalidPriceRange}</FieldFeedback>}
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="submit" variant="outline" disabled={!range}>{copy.applyPrice}</Button>
          <Button type="button" variant="ghost" onClick={() => {
            setMinDraft("");
            setMaxDraft("");
            onChange({ minPrice: undefined, maxPrice: undefined });
          }}>{copy.clearPrice}</Button>
        </div>
      </fieldset>
    </form>
  );
}

function CatalogueFilters({
  copy,
  filters,
  onChange,
  onPriceChange,
  priceDraftKey,
  subcategoryOptions,
}: CatalogueFiltersProps) {
  return (
    <div className="space-y-6">
      {subcategoryOptions?.length && copy.subcategories && copy.all ? (
        <fieldset>
          <legend className="text-h4 font-medium">{copy.subcategories}</legend>
          <div className="mt-3 space-y-1 type-body">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 wrap-anywhere">
              <input
                className="shrink-0 accent-gold-500"
                type="radio"
                name="subcategory"
                checked={!filters.subcategory}
                onChange={() => onChange({ subcategory: undefined })}
              />
              <span>{copy.all}</span>
            </label>
            {subcategoryOptions.map(({ label, value }) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 wrap-anywhere"
              >
                <input
                  className="shrink-0 accent-gold-500"
                  type="radio"
                  name="subcategory"
                  checked={filters.subcategory === value}
                  onChange={() => onChange({ subcategory: value })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <PriceRangeFilters
        key={priceDraftKey}
        copy={copy}
        onChange={onPriceChange}
      />
      <fieldset>
        <legend className="text-h4 font-medium border-b border-border pb-3 block w-full">
          {copy.additional}
        </legend>
        <div className="mt-3 space-y-1">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 type-body">
            <Checkbox
              checked={filters.onDiscount}
              onCheckedChange={(checked) =>
                onChange({ onDiscount: checked === true })
              }
            />
            {copy.onDiscount}
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 type-body">
            <Checkbox
              checked={filters.personalizable}
              onCheckedChange={(checked) =>
                onChange({ personalizable: checked === true })
              }
            />
            {copy.personalizable}
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 type-body">
            <Checkbox
              checked={filters.newArrival}
              onCheckedChange={(checked) =>
                onChange({ newArrival: checked === true })
              }
            />
            {copy.newArrival}
          </label>
        </div>
      </fieldset>
    </div>
  );
}

export function CatalogueProductListing({
  accountId,
  categoryId,
  cityId,
  copy,
  filters,
  listing,
  locale,
  search,
  sort,
  subcategoryOptions,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [priceDraftResetRevision, setPriceDraftResetRevision] = useState(0);
  const [isNavigationPending, startNavigation] = useTransition();
  const invalidUrlRange = !parseCataloguePriceRange(searchParams.get("min_price") ?? "", searchParams.get("max_price") ?? "");

  const navigate = useCallback(
    (
      update: CatalogueListingSearchUpdate,
      resetPriceDraft = true,
    ) => {
      const current = new URLSearchParams(searchParams);
      const next = updateCatalogueListingSearchParams(current, update);
      if (next.toString() === current.toString()) return;
      const href = next.size ? `${pathname}?${next.toString()}` : pathname;

      if (resetPriceDraft) {
        setPriceDraftResetRevision((revision) => revision + 1);
      }
      startNavigation(() => {
        router.push(href, { scroll: false });
      });
    },
    [pathname, router, searchParams],
  );
  const commitPrice = useCallback(
    (updates: Pick<CatalogueProductFilters, "maxPrice" | "minPrice">) =>
      navigate(updates, false),
    [navigate],
  );

  const query = useInfiniteQuery({
    queryKey: catalogueProductsQuery.key({
      accountId,
      categoryId,
      cityId,
      filters,
      locale,
      search,
      sort,
    }),
    queryFn: ({ pageParam, signal }) =>
      getCatalogueProductsClient({
        categoryId,
        cityId,
        filters,
        locale,
        page: pageParam,
        search,
        signal,
        sort,
      }),
    initialData: { pages: [listing], pageParams: [1] },
    initialPageParam: 1,
    getNextPageParam: catalogueProductsQuery.getNextPageParam,
    staleTime: Infinity,
  });
  const products = useMemo(
    () =>
      Array.from(
        new Map(
          (query.data?.pages.flatMap((page) => page.items) ?? []).map(
            (product) => [product.id, product],
          ),
        ).values(),
      ),
    [query.data?.pages],
  );
  const priceDraftKey = JSON.stringify([
    categoryId ?? null,
    cityId,
    locale,
    search ?? null,
    sort,
    filters.subcategory ?? null,
    searchParams.get("min_price"),
    searchParams.get("max_price"),
    filters.onDiscount,
    filters.personalizable,
    filters.newArrival,
    priceDraftResetRevision,
  ]);

  const filtersElement = (
    <CatalogueFilters
      copy={copy.filters}
      filters={filters}
      onChange={navigate}
      onPriceChange={commitPrice}
      priceDraftKey={priceDraftKey}
      subcategoryOptions={subcategoryOptions}
    />
  );

  return (
    <div className="grid gap-8 md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden self-start md:sticky md:top-8 md:block">
        {filtersElement}
      </aside>
      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button
            className="md:hidden"
            variant="outline"
            onClick={() => setFiltersOpen(true)}
          >
            {copy.filterButton}
          </Button>
          <ListingSortControl
            label={copy.sortLabel}
            options={copy.sortOptions}
            sort={sort}
            onChange={(value) => navigate({ sort: value })}
          />
        </div>
        {invalidUrlRange && <div className="mb-3">
          <p role="status" className="type-body text-destructive">{copy.filters.invalidPriceRange}</p>
          <Button variant="outline" onClick={() => navigate({ minPrice: undefined, maxPrice: undefined })}>{copy.filters.clearPrice}</Button>
        </div>}
        {isNavigationPending ? (
          <div aria-busy="true" aria-label={copy.loading}>
            <ProductGridSkeleton className="md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" />
          </div>
        ) : products.length === 0 ? (
          <div className="grid justify-items-center gap-3">
            <EmptyState className="w-full" title={copy.emptyTitle} description={copy.emptyDescription} />
            {(invalidUrlRange || filters.minPrice || filters.maxPrice || filters.subcategory || filters.onDiscount || filters.personalizable || filters.newArrival) &&
              <Button variant="outline" onClick={() => navigate({
                minPrice: undefined, maxPrice: undefined, subcategory: undefined,
                onDiscount: false, personalizable: false, newArrival: false,
              })}>{copy.filters.resetFilters}</Button>}
          </div>
        ) : (
          <ProductGrid
            className="md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 [&_.product-card_h3]:line-clamp-2 [&_.product-card_h3]:min-h-8 [&_.product-card_h3]:whitespace-normal [&_.product-card_h3]:wrap-anywhere"
            wishlistAccountId={accountId}
            badgeLabels={copy.badges}
            locale={locale}
            products={products}
            ratingLabel={(value) =>
              copy.rating.replace("{value}", String(value))
            }
            reviewsLabel={(count) =>
              copy.reviews.replace("{count}", String(count))
            }
            unavailableLabel={copy.unavailable}
          />
        )}
        {!isNavigationPending && query.isFetchingNextPage ? (
          <div aria-busy="true" aria-label={copy.loadingMore} className="mt-8">
            <ProductGridSkeleton
              count={4}
              className="md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            />
          </div>
        ) : null}
        {!isNavigationPending && query.isFetchNextPageError ? (
          <p
            className="mt-6 text-center type-body text-destructive"
            role="alert"
          >
            {copy.nextPageError}
          </p>
        ) : null}
        {!isNavigationPending ? (
          <div className="mt-10 flex justify-center">
            <LoadMoreButton
              hasNextPage={query.hasNextPage === true}
              isLoading={query.isFetchingNextPage}
              label={query.isFetchNextPageError ? copy.retry : copy.loadMore}
              loadingLabel={copy.loadingMore}
              onClick={() => {
                if (!query.isFetchingNextPage) void query.fetchNextPage();
              }}
            />
          </div>
        ) : null}
      </div>
      <RafalModal
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title={copy.filterButton}
        closeLabel={copy.closeFilters}
        showClose
        className="sm:max-w-md"
      >
        {filtersElement}
      </RafalModal>
    </div>
  );
}
