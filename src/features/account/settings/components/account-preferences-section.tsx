"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { readSettings, saveSettings } from "@/features/notifications/actions/notification-actions";
import type { NotificationScope } from "@/features/notifications/api/notifications-api.server";
import { preferenceKeys, type Preferences } from "@/features/notifications/api/parse-notifications";
import { useNotificationLifecycle } from "@/features/notifications/components/notification-lifecycle";

import { PreferencesCard, PreferenceRow } from "./preferences-layout";

export function AccountPreferencesSection({scope, initial}: {scope: NotificationScope; initial: Preferences | null}) {
  const t = useTranslations("Account.settings.notifications");
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState<"saved" | "failed" | "conflict" | null>(null);
  const lastConfirmed = useRef(initial);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const revision = useRef(0);
  const reloadAfterSave = useRef(false);
  function accept(current: Preferences) {
    const before = lastConfirmed.current;
    setDraft(previous => {
      const merged = {...current};
      if (before && previous) {
        for (const key of preferenceKeys) {
          if (previous[key] !== before[key]) merged[key] = previous[key];
        }
      }
      return merged;
    });
    lastConfirmed.current = current;
    setBaseline(current);
  }
  const privacy = useNotificationLifecycle(force => { if (force) void reload(); }, "/account/settings", false);
  async function reload() {
    if (lock.current) {reloadAfterSave.current = true; return;}
    const sequence = ++revision.current;
    const generation = privacy.generation.current;
    const result = await readSettings(scope).catch(() => null);
    if (sequence !== revision.current || generation !== privacy.generation.current) return;
    if (result?.ok) {
      accept(result.value);
      privacy.setConcealed(false);
    } else if (result && !result.ok && result.reason === "expired") privacy.expired();
    else setBaseline(null);
  }
  async function save() {
    if (!draft || !baseline || lock.current || privacy.concealed) return;
    revision.current++;
    lock.current = true;
    setPending(true);
    const generation = privacy.generation.current;
    try {
      const result = await saveSettings(scope, baseline, draft).catch(() => null);
      if (generation !== privacy.generation.current) return;
      if (result?.ok) {
        accept(result.value.current);
        setStatus(result.value.saved ? "saved" : result.value.conflict ? "conflict" : "failed");
      } else if (result && !result.ok && result.reason === "expired") privacy.expired();
      else { setStatus("failed"); reloadAfterSave.current = true; }
    } finally {
      lock.current = false;
      setPending(false);
      if (reloadAfterSave.current) {
        reloadAfterSave.current = false;
        if (document.visibilityState === "visible") void reload();
      }
    }
  }
  return <PreferencesCard heading={t("title")}>
    {!baseline || !draft || privacy.concealed ? <ErrorState title={t("loadFailed")} action={<Button onClick={() => void reload()}>{t("retry")}</Button>} /> :
    <form onSubmit={event => {event.preventDefault(); void save();}}>
      <fieldset disabled={pending}><legend className="sr-only">{t("title")}</legend>
        {preferenceKeys.map(key => <PreferenceRow key={key} control={<Switch id={key} aria-describedby={`${key}-description`} checked={draft[key]} onCheckedChange={value => {
            setStatus(null); setDraft({...draft, [key]: value});
          }} />}>
          <label htmlFor={key} className="type-body font-medium">{t(`${key}.label`)}</label>
          <p id={`${key}-description`} className="type-body-sm text-gray-700">{t(`${key}.description`)}</p>
        </PreferenceRow>)}
      </fieldset>
      <Button type="submit" className="mt-4" loading={pending} loadingLabel={t("saving")}
        disabled={!preferenceKeys.some(key => draft[key] !== baseline[key])}>{t("save")}</Button>
      {status && <p role="status" className="mt-2">{t(status)}</p>}
    </form>}
  </PreferencesCard>;
}
