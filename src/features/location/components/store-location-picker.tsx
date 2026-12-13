"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations, type Locale } from "next-intl";
import { useRef, useState } from "react";
import { LocationSelector } from "@/components/shared/LocationSelector";
import { Button } from "@/components/ui/button";
import { CityPickerDialog } from "@/components/ui/city-picker-dialog";
import { cityOptionLabel } from "@/features/location/city-option-label";
import { ConfirmDialog } from "@/components/ui/rafal-modal";
import { getStoreLocale, getStoreRoute, type CountryCode } from "@/i18n/routing";
import { usePathname, useRouter } from "@/i18n/navigation";
import { getPickerCities, saveStorePreference } from "../actions/store-preference";
import type { LiveStore } from "../api/store-directory";
import type { City } from "../types";
import type { LocationControllerCopy } from "./LocationController";
import { isCatalogueRoute } from "@/lib/catalogue-scope";

import { CountryFlag } from "@/components/ui/country-flag";

export function StoreLocationPicker({ locale, stores, initialCountry, city, copy, initialOpen }: {
  locale: Locale;
  stores: LiveStore[];
  initialCountry: CountryCode;
  city: City | null;
  copy: LocationControllerCopy;
  initialOpen: boolean;
}) {
  const route = getStoreRoute(locale);
  const t = useTranslations("Common.storePicker");
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(initialOpen);
  const [country, setCountry] = useState(initialCountry);
  const [cityId, setCityId] = useState<number | undefined>(initialCountry === route.country ? city?.id : undefined);
  const [confirmingCountry, setConfirmingCountry] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = stores.find((store) => store.code === country);
  const language = selected && !selected.languages.includes(route.language) ? selected.defaultLanguage : route.language;
  const cities = useQuery({
    queryKey: ["location", "store-cities", country, language],
    queryFn: () => getPickerCities(country, language),
    enabled: open,
    retry: false,
  });
  const valid = !!selected && !cities.isError && (cities.data?.length === 0 || cities.data?.some((item) => item.id === cityId));

  async function save() {
    const destination = getStoreLocale(country, language);
    if (pending.current || !valid || !destination) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const result = await saveStorePreference(country, language, cityId ?? null, locale, confirmingCountry !== null);
      if (result.kind === "confirmation-required") { setConfirmingCountry(result.cartCountry); return; }
      if (result.kind !== "saved") throw new Error("Store selection expired");
      setOpen(false);
      setConfirmingCountry(null);
      if (country !== route.country || new URLSearchParams(window.location.search).has("choose-store")) {
        router.replace(isCatalogueRoute(pathname) ? pathname : "/", { locale: destination });
      } else {
        router.refresh();
      }
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function close() {
    if (pending.current) return;
    setConfirmingCountry(null);
    setOpen(false);
  }

  return <>
    <LocationSelector ref={trigger} city={city?.name ?? t("changeMarket")} deliveryLabel={copy.deliveryLabel}
      accessibilityLabel={copy.changeLocation} flag={<CountryFlag country={route.country} />}
      aria-haspopup="dialog" aria-expanded={open || confirmingCountry !== null} onClick={() => {
        setCountry(route.country);
        setCityId(city?.id);
        setFailed(false);
        setOpen(true);
      }} />
    {open && confirmingCountry === null && <CityPickerDialog cities={cities.isError ? [] : cities.data ?? []}
      getOptionLabel={option => cityOptionLabel(option, cities.data ?? [])}
      isOpen isLoading={cities.isPending} selectedCityId={cityId} onClose={close}
      selectionDisabled={saving}
      onSelect={(item) => setCityId(item.id)} selectLabel={t("city")}
      copy={{ title: t("title"), description: t("chooseMarket"), loading: copy.loading,
        empty: cities.isError ? t("directoryError") : t("noDeliveryCities"), close: copy.close, searchLabel: copy.searchLabel,
        searchPlaceholder: copy.selectCity, searchNoResults: copy.searchNoResults }}
      controls={<fieldset className="mb-4">
        <legend className="mb-3 type-caption">{t("country")}</legend>
        <div className="grid gap-3 grid-cols-1">{stores.map((store) =>
          <label key={store.code} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border border-gray-200 px-3 py-2 has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50 has-[:checked]:ring-1 has-[:checked]:ring-gold-500">
            <input type="radio" className="size-5 shrink-0 accent-gray-1000 focus-visible:ring-2 focus-visible:ring-ring" name="store" value={store.code} checked={country === store.code} disabled={saving}
              onChange={() => { setCountry(store.code); setCityId(undefined); }} />
            <CountryFlag country={store.code} />
            <span>{store.name[route.language]}</span><bdi className="ms-auto type-caption">{store.currency}</bdi>
          </label>)}</div>
      </fieldset>}
      footer={<div className="mt-5 grid gap-3">
        {failed && <p role="alert" className="text-destructive">{t("error")}</p>}
        {cities.isError && <Button variant="outline" onClick={() => void cities.refetch()}>{t("retry")}</Button>}
        <Button disabled={!valid || saving} onClick={() => void save()}>{t("confirm")}</Button>
        {stores.find(store => store.code === route.country)?.languages.length === 2 && <button type="button" disabled={saving} className="justify-self-start type-caption text-gold-700" onClick={() => {
          const alternate = getStoreLocale(route.country, route.language === "ar" ? "en" : "ar");
          if (alternate) router.replace(`${pathname}${window.location.search}${window.location.hash}`, { locale: alternate });
        }}>{route.language === "ar" ? "English" : "العربية"}</button>}
      </div>}
    />}
    {confirmingCountry !== null && selected && <ConfirmDialog open returnFocusRef={trigger} dismissible={!saving}
      className="sm:max-w-sm text-start" onOpenChange={(next) => { if (!next) close(); }}
      title={t("switchTitle", { country: selected.name[route.language] })}
      description={t("switchDescription", { country: selected.name[route.language], currentCountry: stores.find(store => store.code === confirmingCountry)?.name[route.language] ?? confirmingCountry })}
      confirmLabel={t("switch")} cancelLabel={t("cancel")} loading={saving} onConfirm={() => void save()}>
      {failed && <p role="alert" className="text-destructive">{t("error")}</p>}
    </ConfirmDialog>}
  </>;
}
