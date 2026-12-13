"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations, type Locale } from "next-intl";
import { useRef, useState } from "react";
import { LocationSelector } from "@/components/shared/LocationSelector";
import { Button } from "@/components/ui/button";
import { CityPickerDialog } from "@/components/ui/city-picker-dialog";
import { ConfirmDialog } from "@/components/ui/rafal-modal";
import { SaudiFlagIcon } from "@/components/ui/icons";
import { getStoreLocale, getStoreRoute, type CountryCode } from "@/i18n/routing";
import { usePathname, useRouter } from "@/i18n/navigation";
import { getPickerCities, saveStorePreference } from "../actions/store-preference";
import type { LiveStore } from "../api/store-directory";
import type { City } from "../types";
import type { LocationControllerCopy } from "./LocationController";
import { catalogueMoneyFormatter } from "@/features/products/utils/catalogue-money";
import { isCatalogueRoute } from "@/lib/catalogue-scope";

function Flag({ country }: { country: CountryCode }) {
  return country === "SA"
    ? <SaudiFlagIcon className="h-4 w-6 shrink-0" />
    : <svg aria-hidden="true" viewBox="0 0 24 16" className="h-4 w-6 shrink-0">
      <path fill="#00732f" d="M0 0h24v16H0z" />
      <path fill="#fff" d="M0 5h24v6H0z" />
      <path fill="#000" d="M0 11h24v5H0z" />
      <path fill="#f00" d="M0 0h6v16H0z" />
    </svg>;
}

export function StoreLocationPicker({ locale, stores, initialCountry, city, copy, suggested }: {
  locale: Locale;
  stores: LiveStore[];
  initialCountry: CountryCode;
  city: City | null;
  copy: LocationControllerCopy;
  suggested: boolean;
}) {
  const route = getStoreRoute(locale);
  const t = useTranslations("Common.storePicker");
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(!city);
  const [country, setCountry] = useState(initialCountry);
  const [cityId, setCityId] = useState<number | undefined>(initialCountry === route.country ? city?.id : undefined);
  const [confirmingCountry, setConfirmingCountry] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cities = useQuery({
    queryKey: ["location", "store-cities", country, route.language],
    queryFn: () => getPickerCities(country, route.language),
    enabled: open,
    retry: false,
  });
  const selected = stores.find((store) => store.code === country);
  const valid = !!selected && !cities.isError && cities.data?.some((item) => item.id === cityId);

  async function save() {
    const destination = getStoreLocale(country, route.language);
    if (pending.current || !valid || cityId === undefined || !destination) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const result = await saveStorePreference(country, route.language, cityId, locale, confirmingCountry !== null);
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
    <LocationSelector ref={trigger} city={city?.name ?? copy.selectCity} deliveryLabel={copy.deliveryLabel}
      accessibilityLabel={copy.changeLocation} flag={<Flag country={route.country} />}
      aria-haspopup="dialog" aria-expanded={open || confirmingCountry !== null} onClick={() => {
        setCountry(route.country);
        setCityId(city?.id);
        setFailed(false);
        setOpen(true);
      }} />
    {open && confirmingCountry === null && <CityPickerDialog cities={cities.data ?? []}
      isOpen isLoading={cities.isPending} selectedCityId={cityId} onClose={close}
      selectionDisabled={saving}
      onSelect={(item) => setCityId(item.id)} selectLabel={t("city")}
      copy={{ title: t("title"), description: t("description"), loading: copy.loading,
        empty: cities.isError ? t("error") : copy.empty, close: copy.close, searchLabel: copy.searchLabel,
        searchPlaceholder: copy.selectCity, searchNoResults: copy.searchNoResults }}
      controls={<fieldset className="mb-4">
        <legend className="mb-3 type-caption">{t("country")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">{stores.filter((store) => store.languages.includes(route.language)).map((store) =>
          <label key={store.code} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border border-gray-200 p-3 has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50 has-[:checked]:ring-1 has-[:checked]:ring-gold-500">
            <input type="radio" className="size-5 shrink-0 accent-gray-1000 focus-visible:ring-2 focus-visible:ring-ring" name="store" value={store.code} checked={country === store.code} disabled={saving}
              onChange={() => { setCountry(store.code); setCityId(undefined); }} />
            <Flag country={store.code} />
            <span>{store.name[route.language]}</span><bdi className="ms-auto type-caption">{catalogueMoneyFormatter(locale, store.currency)
              .formatToParts(0).find(({ type }) => type === "currency")?.value ?? store.currency}</bdi>
          </label>)}</div>
        {suggested && selected?.code === initialCountry && <p className="mt-3 type-caption text-gray-600">{t("suggested", { country: selected.name[route.language] })}</p>}
      </fieldset>}
      footer={<div className="mt-5 grid gap-3">
        {failed && <p role="alert" className="text-destructive">{t("error")}</p>}
        {cities.isError && <Button variant="outline" onClick={() => void cities.refetch()}>{t("retry")}</Button>}
        <Button disabled={!valid || saving} onClick={() => void save()}>{t("confirm")}</Button>
        <button type="button" disabled={saving} className="justify-self-start type-caption text-gold-700" onClick={() => {
          const alternate = getStoreLocale(route.country, route.language === "ar" ? "en" : "ar");
          if (alternate) router.replace(`${pathname}${window.location.search}${window.location.hash}`, { locale: alternate });
        }}>{route.language === "ar" ? "English" : "العربية"}</button>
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
