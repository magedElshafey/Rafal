"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  CheckIcon,
  MapPinIcon,
  SearchIcon,
  XIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type CityPickerOption = {
  id: number;
  name: string;
};

type CityPickerDialogProps<Option extends CityPickerOption> = {
  cities: readonly Option[];
  getOptionLabel?: (city: Option) => string;
  copy: {
    title: string;
    description: string;
    loading: string;
    empty: string;
    close: string;
    searchLabel: string;
    searchPlaceholder: string;
    searchNoResults: string;
  };
  isLoading: boolean;
  isOpen: boolean;
  selectedCityId?: number;
  onClose: () => void;
  onSelect: (city: Option) => void;
  controls?: ReactNode;
  footer?: ReactNode;
  selectLabel?: string;
  selectionDisabled?: boolean;
};

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function CityPickerDialog<Option extends CityPickerOption>({
  cities,
  getOptionLabel,
  copy,
  isLoading,
  isOpen,
  onClose,
  onSelect,
  selectedCityId,
  controls,
  footer,
  selectLabel,
  selectionDisabled,
}: CityPickerDialogProps<Option>) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeCityId, setActiveCityId] = useState<number | undefined>(
    selectedCityId,
  );
  const guidanceId = useId();
  const showGuidance = !isLoading && cities.length === 0;
  const titleId = "city-selection-title";
  const descriptionId = "city-selection-description";
  const listboxId = "city-selection-options";

  const filteredCities = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return cities;

    return cities.filter((city) =>
      (getOptionLabel?.(city) ?? city.name).toLocaleLowerCase().includes(normalizedQuery),
    );
  }, [cities, query, getOptionLabel]);

  useEffect(() => {
    if (!isOpen) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const firstControl = dialogRef.current?.querySelector<HTMLElement>(
      FOCUSABLE_SELECTOR,
    );
    (firstControl ?? dialogRef.current)?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isLoading) return;
    searchRef.current?.focus();
  }, [isLoading, isOpen]);

  if (!isOpen) return null;

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") return;

    const controls = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
    );
    if (controls.length === 0) {
      event.preventDefault();
      return;
    }

    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleComboboxKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (filteredCities.length === 0) return;

    const activeIndex = filteredCities.findIndex(
      (city) => city.id === activeCityId,
    );

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex =
        activeIndex < 0 ? 0 : (activeIndex + 1) % filteredCities.length;
      setActiveCityId(filteredCities[nextIndex].id);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const nextIndex =
        activeIndex <= 0 ? filteredCities.length - 1 : activeIndex - 1;
      setActiveCityId(filteredCities[nextIndex].id);
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      onSelect(filteredCities[activeIndex]);
    }
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  const hasNoSearchResults =
    !isLoading && cities.length > 0 && filteredCities.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-gray-1000/50 p-0 sm:items-start sm:p-6"
      onMouseDown={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        className="relative flex h-[85dvh] w-full max-w-md flex-col rounded-t-lg bg-gray-0 p-6 text-gray-1000 sm:rounded-lg"
      >
        <button
          type="button"
          aria-label={copy.close}
          onClick={onClose}
          className="absolute end-4 top-4 inline-flex size-8 items-center justify-center rounded-full text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <XIcon size={18} />
        </button>

        <div className={cn("mb-5 flex flex-col gap-3", !selectLabel && "items-center text-center")}>
          {!selectLabel && <span className="flex size-12 items-center justify-center rounded-full bg-gold-50 text-gold-700">
            <MapPinIcon size={24} />
          </span>}
          <div className="space-y-2 pe-6">
            <h2 id={titleId} className="text-h3 font-medium">
              {copy.title}
            </h2>
            <p id={descriptionId} className="type-body text-gray-600">
              {copy.description}
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {controls}
        <div className="min-h-24" aria-live="polite" aria-busy={isLoading || undefined}>
          {selectLabel ? (
            <div className="grid gap-2 type-caption">
              <label htmlFor={`${guidanceId}-select`}>{selectLabel}</label>
              <NativeSelect id={`${guidanceId}-select`} aria-describedby={showGuidance ? guidanceId : undefined} loading={isLoading} disabled={isLoading || selectionDisabled || cities.length === 0}
                value={!isLoading && cities.some((city) => city.id === selectedCityId) ? selectedCityId : ""}
                onChange={(event) => {
                  const city = cities.find((item) => String(item.id) === event.target.value);
                  if (city) onSelect(city);
                }}>
                <option value="" disabled>{isLoading ? copy.loading : copy.searchPlaceholder}</option>
                {!isLoading && cities.map((city) => <option key={city.id} value={city.id}>{getOptionLabel?.(city) ?? city.name}</option>)}
              </NativeSelect>
              {showGuidance && <p id={guidanceId} className="wrap-anywhere type-body-sm text-gray-600">{copy.empty}</p>}
            </div>
          ) : isLoading ? (
            <p className="py-8 text-center type-body text-gray-600">
              {copy.loading}
            </p>
          ) : cities.length === 0 ? (
            <p className="py-8 text-center type-body text-gray-600">
              {copy.empty}
            </p>
          ) : (
            <>
              <div className="relative mb-2">
                <SearchIcon
                  size={18}
                  className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-500"
                />
                <label htmlFor="city-search" className="sr-only">
                  {copy.searchLabel}
                </label>
                <Input
                  ref={searchRef}
                  id="city-search"
                  type="search"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-controls={listboxId}
                  aria-expanded="true"
                  aria-activedescendant={
                    activeCityId ? `${listboxId}-${activeCityId}` : undefined
                  }
                  value={query}
                  placeholder={copy.searchPlaceholder}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveCityId(undefined);
                  }}
                  onKeyDown={handleComboboxKeyDown}
                  className="ps-10"
                />
              </div>

              <div
                id={listboxId}
                role="listbox"
                aria-label={copy.searchLabel}
                className="max-h-60 overflow-y-auto overscroll-contain rounded-md border border-gray-200"
              >
                {hasNoSearchResults ? (
                  <div
                    role="option"
                    aria-disabled="true"
                    aria-selected="false"
                    className="px-4 py-8 text-center type-body text-gray-600"
                  >
                    {copy.searchNoResults}
                  </div>
                ) : (
                  filteredCities.map((city) => {
                    const selected = city.id === selectedCityId;
                    const active = city.id === activeCityId;

                    return (
                      <button
                        key={city.id}
                        id={`${listboxId}-${city.id}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseEnter={() => setActiveCityId(city.id)}
                        onClick={() => onSelect(city)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 text-start type-body last:border-b-0",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          active && "bg-gray-50",
                          selected && "bg-gold-50",
                        )}
                      >
                        <span>{getOptionLabel?.(city) ?? city.name}</span>
                        {selected ? (
                          <CheckIcon size={18} className="text-gold-700" />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
        </div>
        {footer && <div className="shrink-0">{footer}</div>}
      </div>
    </div>
  );
}
