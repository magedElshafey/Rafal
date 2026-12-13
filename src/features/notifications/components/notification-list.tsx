"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { unreadSnapshot } from "./notification-bell";
import { useLinkStatus } from "next/link";
import { useTranslations } from "next-intl";
import { Bell, Package, Heart, RotateCcw } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import type { NotificationScope } from "../api/notifications-api.server";
import type { NotificationPage } from "../api/parse-notifications";
import { notificationDestination } from "../api/notification-destination";
import { changeRead, readPage } from "../actions/notification-actions";
import { notifyChange, useNotificationLifecycle } from "./notification-lifecycle";
import { InboxHeading, InboxRow, rowListClass } from "./inbox-layout";

const linkStyle = "inline-flex min-h-11 items-center rounded underline focus-visible:ring-2 focus-visible:ring-ring";
function PageLabel({label}: {label: string}) {
  const {pending} = useLinkStatus();
  const t = useTranslations("Common.notificationInbox");
  return <span aria-live="polite">{pending ? t("loading") : label}</span>;
}

export function NotificationList({scope, page, initial}: {scope: NotificationScope; page: number; initial: NotificationPage | null}) {
  const t = useTranslations("Common.notificationInbox");
  const [data, setData] = useState(initial);
  const [message, setMessage] = useState<"done" | "oneFailed" | "allFailed" | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const cache = useQueryClient();
  const unreadCount = useSyncExternalStore(cache.getQueryCache().subscribe,
    () => cache.getQueryData<number | null>(unreadSnapshot(scope)), () => undefined);
  const refreshDue = useRef(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const request = useRef(0);
  const updated = useRef(Date.now());
  const privacy = useNotificationLifecycle(force => {
    if (!force && Date.now() - updated.current < 30_000) return;
    if (lock.current) refreshDue.current = true;
    else void refresh();
  }, `/notifications?page=${page}`);
  async function refresh() {
    const seq = ++request.current;
    const generation = privacy.generation.current;
    updated.current = Date.now();
    const result = await readPage(scope, page).catch(() => null);
    if (seq !== request.current || generation !== privacy.generation.current) return;
    if (result?.ok) {
      setData(result.value);
      privacy.setConcealed(false);
      setRefreshFailed(false);
    } else if (result && !result.ok && result.reason === "expired") privacy.expired();
    else setRefreshFailed(true);
  }
  async function mark(id: string | null) {
    if (lock.current || refreshFailed || privacy.concealed) return;
    lock.current = true;
    setBusy(true);
    const generation = privacy.generation.current;
    try {
      const result = await changeRead(scope, id).catch(() => null);
      if (result && !result.ok && result.reason === "expired") {
        if (generation === privacy.generation.current) privacy.expired();
        return;
      }
      if (generation === privacy.generation.current) {
        setMessage(result?.ok ? "done" : id ? "oneFailed" : "allFailed");
      }
      notifyChange("read");
    } finally {
      // The local read signal and a visibility restore can both request the
      // same refresh. Consume them together after the write has settled.
      while (refreshDue.current && document.visibilityState === "visible") {
        refreshDue.current = false;
        await refresh();
      }
      refreshDue.current = false;
      lock.current = false;
      setBusy(false);
    }
  }
  const format = new Intl.DateTimeFormat(scope.locale, {dateStyle: "medium", timeStyle: "short", timeZone: "UTC"});
  function timestamp(value: string) {
    // Preserve the wall time and offset supplied by Laravel across stores.
    const offset = /([+-]\d{2}:\d{2})$/.exec(value)?.[1];
    const wallTime = offset ? new Date(value.slice(0, -offset.length) + "Z") : new Date(value);
    return Number.isFinite(wallTime.getTime()) ? format.format(wallTime) + " UTC" + (offset ?? "") : "";
  }
  const pageLink = (n: number, label: string) => <Link prefetch={false} className={linkStyle} href={{pathname: "/notifications", query: {page: n}}}><PageLabel label={label} /></Link>;
  const visible = privacy.concealed ? null : data;
  return <>
    <InboxHeading title={t("title")} actions={<>
      <Link className={linkStyle} href="/account/settings" prefetch={false}>{t("settings")}</Link>
      {visible && visible.pagination.total > 0 && <Button variant="outline" disabled={busy || refreshFailed || (unreadCount === 0 && visible.items.every(row => row.isRead))} onClick={() => void mark(null)}>{t("all")}</Button>}
    </>} />
    {message && !privacy.concealed && <p role="status">{t(message)}</p>}
    {refreshFailed && visible && <div role="alert">{t("refreshFailed")} <Button variant="ghost" onClick={() => void refresh()}>{t("retry")}</Button></div>}
    {!visible && privacy.concealed && !refreshFailed ? <p role="status">{t("loading")}</p> : !visible ? <ErrorState role="status" title={t(page > 1 ? "pageFailed" : "error")} action={<Button onClick={() => void refresh()}>{t("retry")}</Button>} /> :
      !visible.items.length ? (page > visible.pagination.last_page ? <ErrorState title={t("outOfRange")} action={pageLink(visible.pagination.last_page,t("backPage"))} /> :
        <EmptyState title={t("empty")} description={<><Bell aria-hidden="true" className="mx-auto mb-3 size-6" />{t("emptyHelp")}</>} />) :
      <ul className={rowListClass} aria-busy={busy}>{visible.items.map(row => {
        const {kind, href} = notificationDestination(row);
        const Icon = kind === "order" ? Package : kind === "return" ? RotateCcw : kind === "wishlist" ? Heart : Bell;
        return <InboxRow key={row.id} icon={<Icon className="size-5" />} unread={!row.isRead}
          title={href ? <Link className="rounded underline-offset-4 hover:underline focus-visible:ring-2" prefetch={false} href={href}
            onClick={() => { if (!row.isRead) void mark(row.id); }}><bdi>{row.title}</bdi></Link> : <bdi>{row.title}</bdi>}
          body={<bdi>{row.body}</bdi>} footer={<>
            {row.createdAt && <time dateTime={row.createdAt}><bdi>{timestamp(row.createdAt)}</bdi></time>}
            {!row.isRead && <><span className="font-bold">{t("unread")}</span><Button className="ms-auto" variant="ghost"
              disabled={busy || refreshFailed} onClick={() => void mark(row.id)}>{t("one")}</Button></>}
          </>} />;
      })}</ul>}
    {visible && visible.pagination.last_page > 1 && <nav aria-label={t("pagination")} className="mt-4 flex flex-wrap items-center gap-4">
      {page > 1 && pageLink(page - 1,t("prev"))}
      <span>{t("page", {current: page, last: visible.pagination.last_page})}</span>
      {page < visible.pagination.last_page && pageLink(page + 1,t("next"))}
    </nav>}
  </>;
}
