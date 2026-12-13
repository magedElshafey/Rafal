"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { BellIcon } from "@/components/ui/icons";
import type { NotificationScope } from "../api/notifications-api.server";
import { readCount } from "../actions/notification-actions";
import { useNotificationLifecycle } from "./notification-lifecycle";

// Both surfaces observe the same snapshot. Only the bell dispatches count reads.
export function unreadSnapshot(scope: NotificationScope) {
  return ["notifications", scope.customer, scope.locale, "unread"] as const;
}

export function NotificationBell({scope, className}: {scope: NotificationScope; className: string}) {
  const t = useTranslations("Common.notificationInbox");
  const pathname = usePathname();
  const client = useQueryClient();
  const snapshot = unreadSnapshot(scope);
  const [count, setCount] = useState<number | null>(null);
  const sequence = useRef(0);
  const pending = useRef(false);
  const updated = useRef(0);
  const privacy = useNotificationLifecycle(force => { void reconcile(force); });

  async function reconcile(force: boolean) {
    if (document.visibilityState === "hidden" || (!force && (pending.current || Date.now() - updated.current < 30_000))) return;
    const id = ++sequence.current;
    const generation = privacy.generation.current;
    pending.current = true;
    try {
      const result = await readCount(scope).catch(() => null);
      if (id !== sequence.current || generation !== privacy.generation.current) return;
      updated.current = Date.now();
      if (result?.ok) {
        setCount(result.value);
        client.setQueryData(snapshot, result.value);
        privacy.setConcealed(false);
      } else {
        setCount(null);
        client.setQueryData(snapshot, null);
        if (result && !result.ok && result.reason === "expired") privacy.expired();
      }
    } finally {
      if (id === sequence.current) pending.current = false;
    }
  }
  const onEntry = useEffectEvent(() => {
    void reconcile(pathname === "/notifications" && !pending.current);
  });
  useEffect(() => {
    const start = window.setTimeout(onEntry, 0);
    return () => window.clearTimeout(start);
  }, [pathname]);
  const value = privacy.concealed ? undefined : count ?? undefined;
  return <Link href="/notifications" prefetch={false} className={`${className} relative min-h-11 min-w-11`}
    aria-label={value === undefined ? t("title") : t("badge", {count: value})}>
    <BellIcon aria-hidden="true" />
    {value !== undefined && value > 0 && <span aria-hidden="true" className="absolute end-0 top-0 rounded-full bg-gray-1000 px-1 type-caption text-gray-0">{value > 99 ? "99+" : value}</span>}
  </Link>;
}
