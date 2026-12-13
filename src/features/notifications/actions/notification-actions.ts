"use server";

import { getNotifications, getPreferences, getUnreadCount, markRead, putPreferences, type NotificationScope } from "../api/notifications-api.server";
import { preferenceKeys, preferenceValues, type Preferences } from "../api/parse-notifications";
import { ApiError } from "@/lib/api/api-error";

async function attempt<T>(work: () => Promise<T>) {
  try { return {ok: true, value: await work()} as const; }
  catch (error) { return {ok: false, reason: error instanceof ApiError && error.status === 401 ? "expired" : "unavailable"} as const; }
}

export async function readCount(scope: NotificationScope) {
  return attempt(() => getUnreadCount(scope));
}

export async function readPage(scope: NotificationScope, page: number) {
  return attempt(() => getNotifications(scope, page));
}

export async function changeRead(scope: NotificationScope, id: string | null) {
  return attempt(() => markRead(scope, id));
}

export async function readSettings(scope: NotificationScope) {
  return attempt(() => getPreferences(scope));
}

export async function saveSettings(scope: NotificationScope, baseline: Preferences, draft: Preferences) {
  return attempt(async () => {
    const before = preferenceValues(baseline);
    const next = preferenceValues(draft);
    const current = await getPreferences(scope);
    if (preferenceKeys.some(key => current[key] !== before[key])) return {saved: false, conflict: true, current};
    let confirmed = true;
    try { await putPreferences(scope, next); }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) throw error;
      confirmed = false;
    }
    const persisted = await getPreferences(scope);
    return {saved: preferenceKeys.every(key => persisted[key] === next[key]) && (confirmed || preferenceKeys.some(key => before[key] !== next[key])), current: persisted};
  });
}
