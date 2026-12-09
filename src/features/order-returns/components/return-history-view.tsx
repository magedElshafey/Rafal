"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/rafal-modal";
import { Link, useRouter } from "@/i18n/navigation";
import type { ReturnHistoryData } from "../server/partial-returns.server";
import { cancelCustomerReturn, loadCustomerHistory } from "../server/partial-return-actions";
import { returnProgress } from "../utils/return-tracking";

export function ReturnHistoryView({ initial, guest = false, focusId, onRefresh }: { initial: ReturnHistoryData; guest?: boolean; focusId?: number; onRefresh?: () => void }) {
  const t = useTranslations("Account.returnTracking"), p = useTranslations("Account.partialReturns"), locale = useLocale(), router = useRouter();
  const [data, setData] = useState(initial), [notice, setNotice] = useState(""), [pending, setPending] = useState(false), [denied, setDenied] = useState(false);
  const [target, setTarget] = useState<number | null>(null), [ambiguous, setAmbiguous] = useState(false), [acknowledged, setAcknowledged] = useState(false);
  const busy = useRef(false), trigger = useRef<HTMLButtonElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const command = useRef<{ id: number; key: string; body: { expected_order_version: number; expected_return_version: number } } | null>(null);
  const order = data.context.order_number;
  const base = `${guest ? "" : "/account"}/orders/${encodeURIComponent(order)}`;
  useEffect(() => { if (focusId) document.getElementById(`return-${focusId}`)?.focus(); }, [focusId]);
  async function refresh(page = data.meta.current_page) {
    const result = await loadCustomerHistory(locale, order, page, focusId).catch(() => null);
    if (!result) { setNotice("loadFailed"); return false; }
    if (!result.ok) { setNotice([401, 403, 404].includes(result.status) ? "denied" : "loadFailed"); if ([401, 403, 404].includes(result.status)) { setDenied(true); command.current = null; } return false; }
    setData(result.data); setAcknowledged(false);
    return true;
  }
  async function reload(page = data.meta.current_page) {
    if (busy.current) return; busy.current = true; setPending(true);
    try { if (await refresh(page)) setNotice(""); } catch { setNotice("loadFailed"); } finally { busy.current = false; setPending(false); }
  }
  async function cancel() {
    if (busy.current || !target || denied || acknowledged) return;
    const r = [...data.records, ...(data.focused ? [data.focused] : [])].find(r => r.id === target);
    if (!command.current) {
      if (r?.contract_kind !== "partial_returns_v1" || r.status !== "requested" || !r.capabilities.can_cancel) return;
      command.current = { id: r.id, key: crypto.randomUUID(), body: { expected_order_version: data.context.order_version, expected_return_version: r.version } };
    }
    busy.current = true; setPending(true); setNotice("");
    try {
      const c = command.current, result = await cancelCustomerReturn(locale, order, c.id, c.key, c.body);
      if (!result.ok && (result.status === 0 || result.status >= 500 || result.status === 408 || result.code === "OPERATION_IN_PROGRESS")) { setAmbiguous(true); setNotice("ambiguous"); return; }
      command.current = null; setAmbiguous(false); setTarget(null);
      if (result.ok) setAcknowledged(true);
      if (await refresh()) setNotice(result.ok ? "cancelledNotice" : result.status === 409 ? "reviewConflict" : "cancelFailed");
      // O1 and C1 are no-store server reads. Refresh the parent order projection only after resolving this command.
      if (!guest) router.refresh(); else onRefresh?.();
      requestAnimationFrame(() => heading.current?.focus());
    } catch { setAmbiguous(true); setNotice("ambiguous"); }
    finally { busy.current = false; setPending(false); }
  }
  const money = (amount: string) => new Intl.NumberFormat(locale, { style: "currency", currency: data.context.currency }).format(Number(amount));
  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Riyadh" }).format(new Date(value));
  const records = data.focused ? [data.focused, ...data.records] : data.records;
  if (denied) return <p role="alert">{t("denied")}</p>;
  return <section id="returns" className="space-y-5 rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-7" aria-busy={pending}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 ref={heading} tabIndex={-1} className="text-h4 font-bold">{t("title")}</h2>
      {data.context.eligibility.can_create && data.context.financial_data_status === "available" && !pending && !ambiguous && !acknowledged ? <Link className="rounded-md border border-gray-1000 px-4 py-3 type-body-sm" href={`${base}/returns/new`}>{t("requestMore")}</Link> : null}
    </div>
    {notice ? <p role="status" className="type-body-sm">{t(notice)}</p> : null}
    {!data.context.eligibility.can_create ? <p className="type-caption text-gray-500">{p(data.context.eligibility.open_return_id ? "openReturn" : !data.context.eligibility.window_open ? "expired" : "unavailable")}</p> : null}
    {!records.length ? <p>{t("empty")}</p> : null}
    {records.map(r => <article id={`return-${r.id}`} key={r.id} tabIndex={-1} className={`scroll-mt-6 space-y-4 rounded-lg border p-4 sm:p-5 ${r.id === focusId ? "border-gold-500 ring-2 ring-gold-500" : "border-gray-200"}`}>
      <header className="flex flex-wrap justify-between gap-3"><div><h3 className="type-body-sm font-bold"><bdi>{r.contract_kind === "partial_returns_v1" ? r.reference : t("legacyReference", { id: r.id })}</bdi></h3><time className="type-caption text-gray-500" dateTime={r.created_at}>{date(r.created_at)}</time></div><span className="rounded-full bg-gray-100 px-3 py-1 type-caption">{t(`statuses.${["requested", "approved", "partially_approved", "received", "refunded", "rejected", "cancelled", "pending"].includes(r.status) ? r.status : "unknown"}`)}</span></header>
      {r.contract_kind === "legacy_return_v0" ? <div className="space-y-2 type-body-sm"><p>{t("legacy")}</p><p>{r.reason}</p>{r.comment ? <p>{r.comment}</p> : null}{r.decision_note ? <p>{r.decision_note}</p> : null}</div> : <>
        <ol aria-label={t("progress")} className="grid grid-cols-4 gap-2">{returnProgress(r).map((done, i) => <li key={i} className="space-y-2 text-center type-caption"><span aria-hidden className={`mx-auto block size-3 rounded-full ${done ? "bg-success" : "bg-gray-200"}`} /><span className="block">{t(`steps.${i}`)}</span><span className="sr-only">{t(done ? "complete" : "notReached")}</span></li>)}</ol>
        {r.refund_progress === "processing" ? <p role="status" className="type-body-sm">{t("processing")}</p> : null}
        {r.cancellation_reason ? <p className="type-body-sm">{t(`cancellation.${r.cancellation_reason}`)}</p> : null}
        {r.lines.map(line => { const h = data.context.lines.find(h => h.order_line_id === line.order_line_id)!; return <div key={line.order_line_id} className="flex gap-3 border-t border-gray-100 pt-3 type-body-sm">
          {h.image_url ? <Image src={h.image_url} alt="" width={56} height={56} className="size-14 rounded-md object-cover" /> : null}
          <div className="min-w-0 flex-1 space-y-1"><h4 className="font-bold">{h.name}</h4>{h.variant ? <p>{h.variant}</p> : null}{h.engraving_text ? <p>{p("engraving", { text: h.engraving_text })}</p> : null}<p>{p(`reasons.${line.reason_code}`)}</p>
            <p>{t("requested", { count: line.requested_quantity })}{line.approved_quantity !== null ? ` · ${t("approved", { count: line.approved_quantity })} · ${t("rejected", { count: line.rejected_quantity ?? 0 })}` : ""}</p>
            {line.rejection_reason ? <p className="text-destructive">{line.rejection_reason}</p> : null}
            {line.receipt ? <p>{t("receipt", { sellable: line.receipt.sellable_quantity, damaged: line.receipt.damaged_quantity, nonmatching: line.receipt.nonmatching_quantity, missing: line.receipt.missing_quantity })}</p> : null}
            {line.exclusions?.map((e, index) => <p key={index}>{t("excluded", { count: e.quantity, reason: e.reason_text ?? t(`exclusions.${e.reason_code}`) })}</p>)}
            {r.refund ? <p>{t("refundedUnits", { count: line.refunded_quantity })}: <bdi>{money(line.refunded_amount)}</bdi></p> : null}
          </div></div>; })}
        {r.instructions && ["approved", "partially_approved"].includes(r.status) ? <div className="rounded-md bg-gray-50 p-3"><h4 className="type-body-sm font-bold">{t("instructions")}</h4><p className="whitespace-pre-wrap type-body-sm">{r.instructions}</p></div> : null}
        {r.refund ? <div className="space-y-2 type-body-sm text-success"><p>{t("refunded", { amount: money(r.refund.amount) })} · {r.refund.method.kind === "bank_transfer" ? p("bankTransfer") : r.refund.method.provider_label ?? p("originalPayment")} <bdi>{r.refund.method.masked_destination}</bdi> · <time dateTime={r.refund.refunded_at}>{date(r.refund.refunded_at)}</time></p><p>{t("vatIncluded", { amount: money(r.refund.vat) })}</p>{r.refund.fees.map(f => <p key={f.code}>{t(`fees.${f.code}`)}: <bdi>{money(f.amount)}</bdi></p>)}</div> : <p className="type-caption text-gray-500">{t("estimate", { amount: money(r.submission_estimate.amount) })}</p>}
        {r.status === "requested" && r.capabilities.can_cancel ? <Button ref={target === r.id ? trigger : undefined} variant="outline" disabled={pending || ambiguous || acknowledged} onClick={e => { trigger.current = e.currentTarget; setTarget(r.id); setNotice(""); }}>{t("cancel")}</Button> : null}
      </>}
    </article>)}
    <nav aria-label={t("pagination")} className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={pending || ambiguous || data.meta.current_page <= 1} onClick={() => void reload(data.meta.current_page - 1)}>{t("previous")}</Button><span className="type-caption">{t("page", { page: data.meta.current_page, pages: data.meta.last_page })}</span><Button variant="outline" disabled={pending || ambiguous || data.meta.current_page >= data.meta.last_page} onClick={() => void reload(data.meta.current_page + 1)}>{t("next")}</Button><Button variant="ghost" disabled={pending || ambiguous} onClick={() => void reload()}>{t("refresh")}</Button></nav>
    <ConfirmDialog open={target !== null} onOpenChange={open => { if (!open && !busy.current && !ambiguous) { setTarget(null); command.current = null; } }} returnFocusRef={trigger} title={t("cancelTitle")} description={t("cancelDescription")} confirmLabel={t(ambiguous ? "retrySame" : "confirmCancel")} cancelLabel={t("keep")} onConfirm={cancel} loading={pending} loadingLabel={t("cancelling")} dismissible={!pending && !ambiguous} destructive>{notice ? <p role="alert">{t(notice)}</p> : null}</ConfirmDialog>
  </section>;
}
