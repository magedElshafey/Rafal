import "server-only";
import { hasLocale, type Locale } from "next-intl";
import { getCurrentUser } from "@/features/auth/server/auth-boundary";
import { getAccessToken } from "@/features/auth/server/auth-session";
import { routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api/api-error";
import { serverApi } from "@/lib/api/server-api";
import type { RequestConfig } from "@/lib/api/http-client";
import { checkMutation, isNotificationId, parseNotifications, parsePreferences, parseUnreadCount, preferenceValues, type Preferences } from "./parse-notifications";

export type NotificationScope = { locale: Locale; customer: string };

async function request(scope: NotificationScope, config: RequestConfig) {
  if (!scope || !hasLocale(routing.locales, scope.locale)) throw new Error("Invalid locale");
  const user = await getCurrentUser(scope.locale);
  const token = user && user.id === scope.customer ? await getAccessToken() : null;
  if (!token) throw new ApiError({status: 401, message: "Session expired"});
  return serverApi.request<unknown>({...config, locale: scope.locale, headers: {Authorization: `Bearer ${token}`}});
}

export async function getNotifications(scope: NotificationScope, page: number) {
  if (!Number.isSafeInteger(page) || page < 1) throw new Error("Invalid page");
  return parseNotifications(await request(scope, {path: "/notifications", query: {page}}));
}

export async function getUnreadCount(scope: NotificationScope) {
  return parseUnreadCount(await request(scope, {path: "/notifications/unread-count"}));
}

async function mutate(scope: NotificationScope, config: RequestConfig) {
  let status: number | undefined;
  const payload = await request(scope, {...config, onResponseStatus: code => {status = code;}});
  if (status === 204) return;
  checkMutation(payload);
}

export async function markRead(scope: NotificationScope, id: string | null) {
  if (id !== null && !isNotificationId(id)) throw new Error("Invalid notification ID");
  await mutate(scope, id === null ? {method: "POST", path: "/notifications/read-all"} :
    {method: "PATCH", path: `/notifications/${encodeURIComponent(id)}/read`});
}

export async function getPreferences(scope: NotificationScope) {
  return parsePreferences(await request(scope, {path: "/notification-preferences"}));
}

export async function putPreferences(scope: NotificationScope, preferences: Preferences) {
  await mutate(scope, {method: "PUT", path: "/notification-preferences", body: {preferences: preferenceValues(preferences)}});
}
