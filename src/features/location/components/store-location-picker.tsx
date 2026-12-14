"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations, type Locale } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import AppLogo from "@/components/shared/AppLogo";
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
import styles from "./store-transition.module.css";

function showTransition(dialog: HTMLDialogElement) {
  dialog.showModal();
  return () => {
    const surface = dialog.firstElementChild;
    const opacity = surface && getComputedStyle(surface).opacity;
    dialog.close();
    // A locale change unmounts the picker. Only the non-interactive fade survives.
    if (!surface || !opacity || opacity === "0" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const exit = surface.cloneNode(true) as HTMLElement;
    exit.inert = true;
    exit.style.opacity = opacity;
    exit.classList.add(styles.exit);
    document.body.append(exit);
    const fade = exit.getAnimations()[0];
    if (fade) void fade.finished.then(() => exit.remove(), () => exit.remove());
    else exit.remove();
  };
}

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
  const [switching, startSwitch] = useTransition();
  const [transitioning, setTransitioning] = useState(false);
  const transitionCityId = useRef<number | null | undefined>(undefined);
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
  const valid = !!selected && !cities.isPending && !cities.isError && cities.data !== undefined &&
    (cities.data.length === 0 ? cityId === undefined : cities.data.some((item) => item.id === cityId));

  useEffect(() => {
    if (transitionCityId.current !== undefined && (city?.id ?? null) === transitionCityId.current) {
      transitionCityId.current = undefined;
      setTransitioning(false);
    }
  }, [city?.id, transitioning]);

  async function save() {
    const destination = getStoreLocale(country, language);
    if (pending.current || switching || !valid || !destination) return;
    const origin = window.location.href;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    const changed = country !== route.country || (cityId ?? null) !== (city?.id ?? null);
    const showImmediately = changed && (country === route.country || confirmingCountry !== null);
    if (showImmediately) {
      setTransitioning(true);
      if (confirmingCountry === null) setOpen(false);
    }
    try {
      const result = await saveStorePreference(country, language, cityId ?? null, locale, confirmingCountry !== null);
      if (window.location.href !== origin) { transitionCityId.current = undefined; setTransitioning(false); return; }
      if (result.kind === "confirmation-required") { transitionCityId.current = undefined; setTransitioning(false); setConfirmingCountry(result.cartCountry); return; }
      if (result.kind !== "saved") throw new Error("Store selection expired");
      if (changed && country === route.country) transitionCityId.current = cityId ?? null;
      setOpen(false);
      setConfirmingCountry(null);
      if (changed) setTransitioning(true);
      const replace = () => router.replace(isCatalogueRoute(pathname) ? pathname : "/", { locale: destination });
      if (country !== route.country) {
        startSwitch(() => {
          try { replace(); }
          catch { setTransitioning(false); setOpen(true); setFailed(true); }
        });
      } else if (new URLSearchParams(window.location.search).has("choose-store")) {
        replace();
      } else {
        router.refresh();
      }
    } catch {
      transitionCityId.current = undefined;
      setTransitioning(false);
      setOpen(true);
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
    {(switching || transitioning) && selected && <dialog ref={showTransition} aria-label={t("destinationStore", { country: selected.name[route.language] })}
      onCancel={event => event.preventDefault()} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-gold-50 p-0 backdrop:bg-transparent">
      <div className={`${styles.surface} flex min-h-dvh flex-col items-center justify-center bg-gold-50 px-6 py-10 text-center`}>
        <div className={styles.content}>
        <div inert><AppLogo className="text-gray-1000" /></div>
        <div role="status" aria-atomic="true" className="mt-10 max-w-sm">
          <p className="type-body-sm font-medium text-gold-700">{t("nextDestination")}</p>
          <p className="mt-3 flex items-center justify-center gap-3 text-h2 font-bold text-gray-1000">
            <CountryFlag country={country} />{t("destinationStore", { country: selected.name[route.language] })}
          </p>
          <p className="mt-3 type-body text-gray-700">{t("preparingStore")}</p>
        </div>
        <div aria-hidden="true" className="mt-8 h-0.5 w-40 overflow-hidden rounded-full bg-gold-200">
          <div className={`${styles.gold} h-full w-1/2 rounded-full bg-gold-600`} />
        </div>
        </div>
      </div>
    </dialog>}
    <LocationSelector ref={trigger} disabled={switching || transitioning} city={city?.name ?? t("changeMarket")} deliveryLabel={copy.deliveryLabel}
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
        <Button disabled={!valid || saving} aria-busy={saving} onClick={() => void save()}>
          <span aria-live="polite">{saving ? t("saving") : t("confirm")}</span>
        </Button>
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
