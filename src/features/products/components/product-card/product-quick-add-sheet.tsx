"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cartMutationKey, cartMutationScope, cartMutationFilters } from "@/features/cart/api/cart-mutation";
import type { Locale } from "next-intl";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import { RafalModal } from "@/components/ui/rafal-modal";
import { VariantColorSwatch } from "@/components/ui/variant-attribute-value";
import { addCartLine } from "@/features/cart/actions/add-cart-line";
import { invalidateCartRecommendations } from "@/features/cart/api/cart-recommendations-query";
import { beginRecommendationTransition } from "@/features/cart/api/cart-recommendation-lifecycle";
import {
  currentCartQueryOptions,
  currentCartQueryKey,
  currentCartQueryKeyRoot,
  setCurrentCartQueryData,
} from "@/features/cart/api/cart-query";
import type {
  AddCartLineError,
  AddCartLineInput,
  CartSnapshot,
} from "@/features/cart/types/cart.types";
import { useBrowsingCity } from "@/features/location/components/browsing-city-provider";
import { quickAddSelectionQueryOptions } from "@/features/products/api/quick-add-selection.client";
import type { QuickAddSelectionVariant } from "@/features/products/types/quick-add-selection.types";
import {
  canSubmitQuickAddSelection,
  getQuickAddFailureRefreshTargets,
  getQuickAddRemainingQuantity,
  quickAddCityContextMatches,
} from "@/features/products/utils/quick-add-selection";
import {
  isProductOptionValueAvailable,
  resolveProductVariant,
  type SelectedProductOptions,
} from "@/features/products/utils/product-variant-resolver";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/api-error";
import { useRafalToast } from "@/lib/rafal-toast";
import { cn } from "@/lib/utils";
import { getVariantAttributeLabel } from "@/lib/variant-attributes";
import { ProductPersonalizationFields } from "@/features/products/components/product-personalization-fields";
import type { ProductPersonalizationInput } from "@/features/products/types/product-details.types";
import { validateProductPersonalization } from "@/features/products/utils/validate-product-personalization";

export type QuickAddSuccessHandler = (cart: CartSnapshot, trigger: HTMLButtonElement | null) => void;

type ProductQuickAddSheetProps = {
  onAdded?: QuickAddSuccessHandler;
  cityId: number | null;
  locale: Locale;
  onOpenChange: (open: boolean) => void;
  productName: string;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  slug: string;
};

function getAddErrorKey(error: AddCartLineError) {
  switch (error.code) {
    case "location-required":
      return "errors.locationRequired";
    case "unavailable-at-location":
      return "errors.unavailableAtLocation";
    case "out-of-stock":
    case "stock-limit-reached":
      return "errors.outOfStock";
    case "quantity-limit-exceeded":
      return "errors.quantityLimit";
    case "product-unavailable":
      return "errors.productUnavailable";
    case "variant-invalid":
      return "errors.variantInvalid";
    case "cart-session-failure":
    case "cart-country-conflict":
      return "errors.cartSessionFailure";
    case "invalid-personalization":
      return "errors.invalidPersonalization";
    case "invalid-input":
    case "validation-rejected":
    case "line-not-found":
    case "service-unavailable":
      return "errors.serviceUnavailable";
  }
}

function getReadErrorKey(error: unknown) {
  if (!(error instanceof ApiError)) return "sheet.readError";
  if (error.code === "product-unavailable") return "sheet.productUnavailable";
  if (error.code === "product-configuration-invalid") {
    return "sheet.productConfigurationInvalid";
  }
  if (error.code === "location-required") return "errors.locationRequired";
  if (error.code === "city-context-changed") return "sheet.cityChanged";
  return "sheet.readError";
}

function formatPrice(locale: Locale, variant: QuickAddSelectionVariant) {
  const currency = new Intl.NumberFormat(locale, {
    currency: variant.pricing.current.currency,
    style: "currency",
  });
  return {
    current: currency.format(variant.pricing.current.amount),
    compareAt: variant.pricing.compareAt
      ? currency.format(variant.pricing.compareAt.amount)
      : null,
  };
}

export function ProductQuickAddSheet({
  onAdded,
  cityId,
  locale,
  onOpenChange,
  productName,
  returnFocusRef,
  slug,
}: ProductQuickAddSheetProps) {
  const rafalToast = useRafalToast();
  const t = useTranslations("Common.productListing.quickAdd");
  const optionInputPrefix = useId();
  const queryClient = useQueryClient();
  const { committedCity, isChanging: cityTransitionLocked } = useBrowsingCity();
  const [selectedOptions, setSelectedOptions] =
    useState<SelectedProductOptions>({});
  const selectedOptionsRef = useRef(selectedOptions);
  const [quantity, setQuantity] = useState(1);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!limitNotice) return;
    const timer = setTimeout(() => setLimitNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [limitNotice]);
  const [personalizationDraft, setPersonalizationDraft] = useState<ProductPersonalizationInput | null>(null);
  const activationLockedRef = useRef(false);
  const pendingSuccessRef = useRef<(() => void) | null>(null);
  const selectionQueryOptions = quickAddSelectionQueryOptions(
    locale,
    slug,
    cityId ?? 0,
  );
  const selectionQuery = useQuery({
    ...selectionQueryOptions,
    enabled: cityId !== null,
    refetchOnMount: "always",
  });
  const cartQuery = useQuery({
    ...currentCartQueryOptions(locale, null),
    enabled: cityId !== null,
    refetchOnMount: "always",
    staleTime: 0,
  });
  const selection =
    selectionQuery.data?.kind === "selection"
      ? selectionQuery.data.data
      : null;
  const variant = selection
    ? resolveProductVariant(selection.product.variants, selectedOptions)
    : null;
  const availability = variant?.availability ?? null;
  const productLimit = selection?.product.maxCartItemQuantity;
  const personalization = selection?.product.personalization;
  const firstLanguage = personalization?.enabled ? personalization.allowedLanguages[0] : undefined;
  const personalizationInput = personalizationDraft ?? (firstLanguage ? { language: firstLanguage, text: "" } : null);
  const personalizationValidation = personalization?.enabled && personalizationInput
    ? validateProductPersonalization(personalization, personalizationInput) : null;
  const personalizationValid = !personalization?.enabled || personalizationValidation?.valid === true;
  const remainingAddable =
    variant && availability?.status === "available"
      ? getQuickAddRemainingQuantity(
          availability.maxOrderQuantity,
          productLimit ?? availability.maxOrderQuantity,
          cartQuery.data,
          selection!.product.id,
          variant.id,
        )
      : null;
  const contextMatches = quickAddCityContextMatches(
    selection?.city.id ?? null,
    committedCity?.id ?? null,
  );
  const latestContextRef = useRef({ cityId: committedCity?.id ?? null, cityTransitionLocked, selection });
  useEffect(() => {
    latestContextRef.current = { cityId: committedCity?.id ?? null, cityTransitionLocked, selection };
  }, [committedCity?.id, cityTransitionLocked, selection]);
  const reconcileCart = async () => {
    await queryClient.invalidateQueries({ queryKey: currentCartQueryKeyRoot, refetchType: "none" });
    await queryClient.fetchQuery(currentCartQueryOptions(locale, null))
      .then(cart => setCurrentCartQueryData(queryClient, locale, cart)).catch(() => {});
  };
  const mutation = useMutation({
    mutationKey: cartMutationKey,
    scope: cartMutationScope,
    mutationFn: async (input: AddCartLineInput) => {
      await queryClient.cancelQueries({ queryKey: currentCartQueryKeyRoot });
      return addCartLine(input, locale);
    },
    onMutate: async () => {
      const transition = beginRecommendationTransition(queryClient);
      await transition.ready;
      return transition;
    },
    retry: false,
    onError: reconcileCart,
    onSuccess: async (result) => {
      if (!result.ok) {
        if (result.error.code === "quantity-limit-exceeded") {
          setLimitNotice(t("errors.quantityLimitAtMax", { max: result.error.maxOrderQuantity }));
        }
        // Server Actions return these failures even when Laravel may have accepted the write.
        if (result.error.code === "service-unavailable" || result.error.code === "cart-session-failure") {
          await reconcileCart();
          return;
        }
        const refreshTargets = getQuickAddFailureRefreshTargets(
          result.error.code,
        );
        if (refreshTargets.selection) {
          void queryClient.invalidateQueries({
            exact: true,
            queryKey: selectionQueryOptions.queryKey,
          });
        }
        if (refreshTargets.canonicalCart) {
          void queryClient.invalidateQueries({
            exact: true,
            queryKey: currentCartQueryKey(locale, null),
          });
        }
        return;
      }
      setCurrentCartQueryData(queryClient, locale, result.cart);
      void invalidateCartRecommendations(queryClient);
      if (onAdded) {
        pendingSuccessRef.current = () => onAdded(result.cart, returnFocusRef.current);
      }
      onOpenChange(false);
      if (!onAdded) rafalToast.success(
        t("success", { name: selection?.product.name ?? productName }),
      );
    },
    onSettled: (_data, _error, _variables, transition) => {
      transition?.finish();
      activationLockedRef.current = false;
    },
  });
  const mutationError = mutation.isError
    ? ({ code: "service-unavailable" } satisfies AddCartLineError)
    : mutation.data && !mutation.data.ok
      ? mutation.data.error
      : null;
  const canAdd =
    !selectionQuery.isFetching &&
    !selectionQuery.isError && !cartQuery.isFetching && !cartQuery.isError && personalizationValid &&
    canSubmitQuickAddSelection({
      availability,
      cityContextMatches: contextMatches,
      cityTransitionLocked,
      mutationLocked: mutation.isPending,
      quantity,
      remainingAddable,
      variantId: variant?.id ?? null,
    });

  const handleAdd = () => {
    if (
      !selection ||
      !variant ||
      selectedOptionsRef.current !== selectedOptions ||
      latestContextRef.current.selection !== selection || latestContextRef.current.cityTransitionLocked ||
      latestContextRef.current.cityId !== selection.city.id ||
      !canAdd || queryClient.isMutating(cartMutationFilters) > 0 ||
      !canSubmitQuickAddSelection({
        availability: variant.availability,
        cityContextMatches: quickAddCityContextMatches(
          selection?.city.id ?? null,
          committedCity?.id ?? null,
        ),
        cityTransitionLocked,
        mutationLocked: mutation.isPending || activationLockedRef.current,
        quantity,
        remainingAddable,
        variantId: variant.id,
      })
    ) {
      return;
    }
    const latest = queryClient.getQueryState<CartSnapshot>(currentCartQueryKey(locale, null));
    const latestRemaining = variant.availability.status === "available"
      ? getQuickAddRemainingQuantity(variant.availability.maxOrderQuantity, productLimit ?? variant.availability.maxOrderQuantity, latest?.data, selection.product.id, variant.id) : null;
    if (!latest?.data || latest.isInvalidated || latest.status === "error" || latest.fetchStatus === "fetching" ||
      latestRemaining === null || quantity > latestRemaining) return;
    activationLockedRef.current = true;
    mutation.mutate({
      productId: selection.product.id,
      quantity,
      variantId: variant.id,
      ...(personalization?.enabled && personalizationInput ? { personalization: personalizationInput } : {}),
    });
  };

  const productHref = `/products/${slug}`;
  const quantityReady =
    !selectionQuery.isFetching &&
    variant?.availability.status === "available" &&
    remainingAddable !== null &&
    remainingAddable > 0 &&
    contextMatches &&
    !cityTransitionLocked &&
    !mutation.isPending;
  const detailLink = (
    <Link
      href={productHref}
      className="inline-flex min-h-11 items-center justify-center type-caption font-medium text-gold-700 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      onClick={() => onOpenChange(false)}
    >
      {t("sheet.viewDetails")}
    </Link>
  );

  return (
    <RafalModal
      onAfterClose={onAdded ? () => {
        const notify = pendingSuccessRef.current;
        pendingSuccessRef.current = null;
        notify?.();
      } : undefined}
      className="sm:max-w-2xl"
      scrollableBody
      description={selection ? t("sheet.city", { city: selection.city.name }) : undefined}
      footer={cityId !== null && !selectionQuery.isPending && !selectionQuery.isError && selection ? (
          <div className="space-y-2" data-quick-add-region="purchase">
            <p id={`${optionInputPrefix}-guidance`} className="type-caption text-gray-600" role="status">
              {!mutation.isPending && (!variant ? t("sheet.completeSelection") : !personalizationValid ? t("sheet.completePersonalization") : !contextMatches ? t("sheet.cityChanged") : null)}
            </p>
            <Button
              className="w-full"
              data-quick-add-action="add"
              aria-describedby={`${optionInputPrefix}-guidance`}
              disabled={!canAdd}
              loading={mutation.isPending}
              loadingLabel={t("sheet.adding")}
              onClick={handleAdd}
              size="lg"
            >
              {t("sheet.addToCart")}
            </Button>
            {mutationError && mutationError.code !== "quantity-limit-exceeded" ? (
              <p
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 type-body-sm text-destructive"
                role="status"
              >
                {("message" in mutationError && mutationError.message) || t(getAddErrorKey(mutationError))}
              </p>
            ) : null}
            <div className="text-center">{detailLink}</div>
          </div>
      ) : undefined}
      closeLabel={t("sheet.close")}
      onOpenChange={onOpenChange}
      open
      returnFocusRef={returnFocusRef}
      showClose
      title={selection?.product.name ?? productName}
    >
      {cityId === null ? (
        <p className="min-h-24 type-body text-destructive" role="status">{t("errors.locationRequired")}</p>
      ) : selectionQuery.isPending ? (
        <div
          aria-busy="true"
          className="min-h-48 flex items-center justify-center rounded-md bg-gray-50 p-5 type-body text-gray-600"
          role="status"
        >
          {t("sheet.loading")}
        </div>
      ) : selectionQuery.isError ? (
        <div className="min-h-32 space-y-4">
          <p className="type-body text-destructive" role="status">
            {t(getReadErrorKey(selectionQuery.error))}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => void selectionQuery.refetch()}>
              {t("sheet.retry")}
            </Button>
            {detailLink}
          </div>
        </div>
      ) : selectionQuery.data?.kind === "journey-changed" ? (
        <div className="min-h-32 space-y-4">
          <p className="type-body text-gray-700" role="status">
            {t(
              selectionQuery.data.journey === "customize"
                ? "sheet.customizeChanged"
                : "sheet.directChanged",
            )}
          </p>
          {detailLink}
        </div>
      ) : selection ? (
        <div className="space-y-4">
          <div
            className="min-h-16 space-y-1"
            data-quick-add-region="summary"
          >
            {variant ? (
              <>
              {(() => {
                const price = formatPrice(locale, variant);
                return (
                  <p className="flex min-h-8 flex-wrap items-baseline gap-2 tabular-nums">
                    <strong className="text-h3 text-gray-900">
                      <bdi>{price.current}</bdi>
                    </strong>
                    {price.compareAt ? (
                      <del className="type-body text-gray-400">
                        <bdi>{price.compareAt}</bdi>
                      </del>
                    ) : null}
                  </p>
                );
              })()}
              <p
                className={cn(
                  "type-body-sm font-medium",
                  variant.availability.status === "available" &&
                    remainingAddable !== 0
                    ? "text-success"
                    : "text-destructive",
                )}
                role="status"
              >
                {variant.availability.status === "available"
                  ? remainingAddable === 0 ? null : t("sheet.available")
                  : variant.availability.status === "out_of_stock"
                    ? t("errors.outOfStock")
                    : t("errors.unavailableAtLocation")}
              </p>
              </>
            ) : (
              <p className="type-body-sm text-gray-500" role="status">
                {t("sheet.completeSelection")}
              </p>
            )}
          </div>

          <div className="space-y-4">
            {selection.product.options.map((option, optionIndex) => {
              const optionLabel = getVariantAttributeLabel(option.key, {
                color: t("sheet.options.color"),
                size: t("sheet.options.size"),
              });
              return (
                <fieldset key={option.id} className="min-w-0">
                  <legend className="type-label text-gray-900">
                    {optionLabel}
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {option.values.map((value, valueIndex) => {
                      const selectable = isProductOptionValueAvailable(
                        selection.product.variants,
                        selectedOptions,
                        option.id,
                        value.id,
                      );
                      const selected = selectedOptions[option.id] === value.id;
                      const inputId = `${optionInputPrefix}-${optionIndex}-${valueIndex}`;
                      return (
                        <label
                          key={value.id}
                          className={cn(
                            "relative min-w-0 max-w-full cursor-pointer",
                            !selectable && "cursor-not-allowed opacity-50",
                          )}
                          htmlFor={inputId}
                        >
                          <input
                            checked={selected}
                            className="peer sr-only"
                            disabled={!selectable}
                            id={inputId}
                            name={`${optionInputPrefix}-${option.id}`}
                            onChange={() => {
                              mutation.reset();
                              setLimitNotice(null);
                              setQuantity(1);
                              const nextOptions = {
                                ...selectedOptionsRef.current,
                                [option.id]: value.id,
                              };
                              selectedOptionsRef.current = nextOptions;
                              setSelectedOptions(nextOptions);
                            }}
                            type="radio"
                            value={value.id}
                          />
                          <span className="flex min-h-11 min-w-11 items-center gap-2 break-words rounded-md border border-gray-200 bg-gray-0 py-2 pe-8 ps-3 type-body-sm peer-checked:border-gold-600 peer-checked:bg-gold-50 peer-checked:ring-1 peer-checked:ring-gold-600 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2">
                            {option.key === "color" ? (
                              <VariantColorSwatch value={value.id} />
                            ) : null}
                            <span className="min-w-0 break-words">{value.label}</span>
                          </span>
                          <CheckIcon
                            aria-hidden="true"
                            className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2 text-gold-700 opacity-0 peer-checked:opacity-100"
                          />
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>

          {personalization?.enabled && <ProductPersonalizationFields compact
            locale={locale} product={selection.product} personalizationInput={personalizationInput}
            personalizationValidation={personalizationValidation}
            onChangeText={text => { if (personalizationInput) setPersonalizationDraft({ ...personalizationInput, text }); }}
            onSelectLanguage={language => setPersonalizationDraft({ language, text: personalizationInput?.text ?? "" })}
          />}

          <div className="space-y-2 border-t border-gray-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="type-label text-gray-700">{t("sheet.quantity")}</span>
              <div className="flex h-11 items-center rounded-md border border-gray-300 bg-gray-0">
                <button
                  aria-label={t("sheet.decrease")}
                  className="size-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-gray-300"
                  disabled={!quantityReady || quantity <= 1}
                  onClick={() => { setLimitNotice(null); setQuantity((current) => Math.max(1, current - 1)); }}
                  type="button"
                >
                  −
                </button>
                <output
                  aria-label={t("sheet.quantityValue", { quantity })}
                  className="min-w-8 text-center type-body font-medium"
                >
                  {quantity}
                </output>
                <button
                  aria-label={t("sheet.increase")}
                  className="size-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-gray-300"
                  disabled={
                    !quantityReady || quantity >= (remainingAddable ?? 0)
                  }
                  onClick={() => {
                    const next = Math.min(remainingAddable ?? quantity, quantity + 1);
                    setQuantity(next);
                    if (next !== remainingAddable || availability?.status !== "available" || !selection || !variant) return;
                    const productHeld = cartQuery.data?.lines.reduce((sum, line) => sum + (line.product.id === selection.product.id ? line.quantity : 0), 0) ?? 0;
                    const variantHeld = cartQuery.data?.lines.reduce((sum, line) => sum + (line.variant.id === variant.id ? line.quantity : 0), 0) ?? 0;
                    const stockLower = availability.maxOrderQuantity - variantHeld < (productLimit ?? availability.maxOrderQuantity) - productHeld;
                    setLimitNotice(stockLower
                      ? t("errors.stockLimitAtMax", { max: availability.maxOrderQuantity })
                      : t("errors.quantityLimitAtMax", { max: productLimit ?? availability.maxOrderQuantity }));
                  }}
                  type="button"
                >
                  +
                </button>
              </div>
            </div>
            <div
              className="min-h-5 type-caption text-gray-600"
              data-quick-add-region="quantity-helper"
            >
              {cartQuery.isPending ? (
                <p aria-busy="true" role="status">
                  {t("sheet.cartLoading")}
                </p>
              ) : cartQuery.isError ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-destructive" role="status">
                    {t("sheet.cartError")}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void cartQuery.refetch()}
                  >
                    {t("sheet.retry")}
                  </Button>
                </div>
              ) : limitNotice ? (
                <p role="status" className="text-gold-700">{limitNotice}</p>
              ) : (
                <span aria-hidden="true">&nbsp;</span>
              )}
            </div>
          </div>

        </div>
      ) : null}
    </RafalModal>
  );
}
