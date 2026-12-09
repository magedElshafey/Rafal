"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useRouter } from "@/i18n/navigation";
import type { CreateReturnInput, CustomerQuote, ReturnContext, ReturnReason } from "../api/partial-return-dto";
import { loadReturnContext, quoteCustomerReturn, submitCustomerReturn } from "../server/partial-return-actions";
import { quoteMatches, selectionIdentity, selectionOf, validateReturnDraft, type ReturnDraft } from "../utils/partial-return-form";
import { ReturnEvidenceInput } from "./return-evidence-input";

const conflicts = new Set(["STALE_ORDER_VERSION", "STALE_RETURN_VERSION", "STALE_QUOTE", "INVALID_QUOTE", "OPEN_RETURN_EXISTS", "RETURN_WINDOW_EXPIRED", "QUANTITY_UNAVAILABLE", "INVALID_QUANTITY"]);
export function PartialReturnForm({ initial, basePath }: { initial: ReturnContext; basePath: string }) {
  const t = useTranslations("Account.partialReturns"), locale = useLocale(), router = useRouter();
  const [context, setContext] = useState(initial), [draft, setDraft] = useState<ReturnDraft>({}), [bank, setBank] = useState({ iban: "", account_holder: "" });
  const [quote, setQuote] = useState<CustomerQuote | null>(null), [quoting, setQuoting] = useState(false), [quoteFailed, setQuoteFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false), [pending, setPending] = useState(false), [ambiguous, setAmbiguous] = useState(false), [sessionLost, setSessionLost] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({}), [notice, setNotice] = useState("");
  const generation = useRef(0), busy = useRef(false), command = useRef<{ key: string; body: CreateReturnInput } | null>(null), errorFocus = useRef<HTMLDivElement>(null);
  const identity = selectionIdentity(selectionOf(draft));
  const completeSelection = Object.values(draft).filter(l => l.quantity > 0).every(l => !!l.reason);
  const selected = selectionOf(draft);
  const locked = pending || ambiguous || sessionLost;
  const money = (value: string) => new Intl.NumberFormat(locale, { style: "currency", currency: context.currency }).format(Number(value));
  function invalidate(financial = false) { setConfirmed(false); setErrors({}); command.current = null; if (financial) { generation.current++; setQuote(null); setQuoting(false); } }
  function changeLine(id: number, update: Partial<ReturnDraft[number]>, financial = false) {
    invalidate(financial);
    setDraft(current => ({ ...current, [id]: { ...(current[id] ?? { quantity: 0, reason: "", note: "", evidence: [], unresolved: false }), ...update } }));
  }
  async function reconcile() {
    const fresh = await loadReturnContext(locale, context.order_number);
    if (fresh.ok) { setContext(fresh.data); setQuote(null); generation.current++; }
    else if (fresh.status === 401 || fresh.status === 403) { setBank({ iban: "", account_holder: "" }); command.current = null; setSessionLost(true); }
  }
  async function getQuote() {
    const current = ++generation.current; setQuoting(true); setQuoteFailed(false); setConfirmed(false);
    try {
      const result = await quoteCustomerReturn(locale, context.order_number, context.order_version, selected);
      if (current !== generation.current) return;
      if (result.ok && quoteMatches(result.data, context, draft)) setQuote(result.data);
      else {
        setQuote(null); setQuoteFailed(true); setQuoting(false);
        if (!result.ok && (conflicts.has(result.code) || result.status === 409 || result.status === 401 || result.status === 403)) { setNotice(result.status === 401 || result.status === 403 ? "sessionLost" : "changed"); await reconcile(); }
      }
    } catch { if (current === generation.current) { setQuote(null); setQuoteFailed(true); } }
    finally { if (current === generation.current) setQuoting(false); }
  }
  useEffect(() => {
    if (!completeSelection || identity === "[]" || !context.eligibility.can_create || context.financial_data_status !== "available") return;
    const timer = setTimeout(() => void getQuote(), 250);
    const counter = generation;
    return () => { clearTimeout(timer); counter.current++; };
    // Calculation depends only on authoritative version and financial selection, not notes, files or banking.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, context.order_version, completeSelection]);
  useEffect(() => () => { generation.current++; command.current = null; }, []);
  function report(next: Record<string, string>) { setErrors(next); requestAnimationFrame(() => errorFocus.current?.focus()); }
  async function submit() {
    if (busy.current) return;
    if (!ambiguous) {
      const next = validateReturnDraft(context, draft, bank);
      if (!quoteMatches(quote, context, draft) || !confirmed) next.form = "confirmRequired";
      if (Object.keys(next).length) { report(next); return; }
      command.current = { key: crypto.randomUUID(), body: { expected_order_version: context.order_version, quote_token: quote!.quote_token!,
        lines: selected.map(l => ({ ...l, note: draft[l.order_line_id].note.trim() || null, evidence_ids: draft[l.order_line_id].evidence })),
        bank_details: context.refund_method.kind === "bank_transfer" ? { iban: bank.iban.replace(/\s/g, "").toUpperCase(), account_holder: bank.account_holder.trim() } : null } };
    }
    if (!command.current) return;
    busy.current = true; setPending(true); setNotice("");
    try {
      const result = await submitCustomerReturn(locale, context.order_number, command.current.key, command.current.body);
      if (result.ok) {
        setBank({ iban: "", account_holder: "" }); command.current = null; setAmbiguous(false);
        router.replace(`${basePath}/${result.data.return_id}/submitted`);
        return;
      }
      if (result.status === 0 || result.status >= 500 || result.status === 408) { setAmbiguous(true); setNotice("ambiguous"); return; }
      setAmbiguous(false); setConfirmed(false); command.current = null;
      if (result.status === 401 || result.status === 403) { setBank({ iban: "", account_holder: "" }); setSessionLost(true); setNotice("sessionLost"); }
      else {
        const next: Record<string, string> = {};
        for (const id of result.lineIds) if (context.lines.some(l => l.order_line_id === id)) next[id] = "lineInvalid";
        if (!result.lineIds.length) for (const field of result.fields) { const match = /^lines\.(\d+)\./.exec(field); if (match && selected[Number(match[1])]) next[selected[Number(match[1])].order_line_id] = "lineInvalid"; }
        setErrors(next); setNotice(result.code === "RETURN_WINDOW_EXPIRED" ? "expired" : result.status === 409 || conflicts.has(result.code) ? "changed" : "validationFailed");
        if (result.status === 409 || conflicts.has(result.code)) await reconcile();
      }
    } catch { setAmbiguous(true); setNotice("ambiguous"); }
    finally { busy.current = false; setPending(false); requestAnimationFrame(() => errorFocus.current?.focus()); }
  }
  return <form noValidate onSubmit={e => { e.preventDefault(); void submit(); }} className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-h2 font-bold text-gray-1000">{t("title", { order: context.order_number })}</h1><p className="mt-3 type-body-sm text-gray-600">{t("intro")}</p></div>
      {context.window_closes_at ? <p className="type-caption text-gray-500">{t("deadline", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(context.window_closes_at)) })}</p> : null}</div>
    <div ref={errorFocus} tabIndex={-1} role="alert" className="type-body-sm text-red-600">
      {notice ? t(notice) : null}{Object.keys(errors).length ? <p>{t(errors.form ?? "fixFields")}</p> : null}
      {!context.eligibility.can_create ? <p>{t(context.eligibility.open_return_id ? "openReturn" : !context.eligibility.window_open ? "expired" : "unavailable")}</p> : null}
    </div>
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <fieldset disabled={locked} className="min-w-0 space-y-6 rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-7">
        <legend className="sr-only">{t("choose")}</legend><h2 className="type-label font-bold">{t("choose")}</h2>
        <label className="flex items-center gap-3 type-body-sm"><input type="checkbox" className="size-5 accent-black" checked={context.lines.some(l => l.quantities.available_quantity > 0) && context.lines.filter(l => l.quantities.available_quantity > 0).every(l => draft[l.order_line_id]?.quantity === l.quantities.available_quantity)} disabled={!context.eligibility.can_create} onChange={e => {
          const checked = e.target.checked; invalidate(true); setDraft(current => Object.fromEntries(context.lines.map(line => [line.order_line_id, { ...(current[line.order_line_id] ?? { reason: "", note: "", evidence: [], unresolved: false }), quantity: checked ? line.quantities.available_quantity : 0 }])));
        }} />{t("selectAll")}</label>
        {context.lines.map(line => {
          const row = draft[line.order_line_id], chosen = !!row?.quantity, available = line.quantities.available_quantity;
          return <section key={line.order_line_id} className="space-y-4 border-t border-gray-200 pt-5" aria-label={line.name}>
            <div className="flex items-start gap-3 rounded-lg border border-gray-200 p-4">
              <input aria-label={t("selectProduct", { name: line.name })} type="checkbox" className="mt-2 size-5 shrink-0 accent-black" checked={chosen} disabled={!available || !context.eligibility.can_create} onChange={e => changeLine(line.order_line_id, { quantity: e.target.checked ? available : 0 }, true)} />
              {line.image_url ? <Image src={line.image_url} alt="" width={64} height={64} className="size-16 rounded-md object-cover" /> : <div aria-hidden className="size-16 shrink-0 rounded-md bg-gray-100" />}
              <div className="min-w-0 flex-1 space-y-1"><h3 className="type-body-sm font-bold">{line.name}</h3>{line.variant ? <p className="type-caption">{line.variant}</p> : null}{line.engraving_text ? <p className="type-caption text-gold-600">{t("engraving", { text: line.engraving_text })}</p> : null}
                <p className="type-caption text-gray-500">{t("quantities", { delivered: line.delivered_quantity, available })}</p>{!available ? <p className="type-caption">{t("noQuantity")}</p> : null}
                {line.paid_line_amount ? <p className="type-caption">{t("paidLine", { amount: money(line.paid_line_amount) })}</p> : null}
              </div>
            </div>
            {chosen ? <div className="space-y-4">
              <div className="flex items-center gap-3"><Button type="button" variant="ghost" aria-label={t("decrease", { name: line.name })} disabled={row.quantity <= 1} onClick={() => changeLine(line.order_line_id, { quantity: row.quantity - 1 }, true)}>−</Button><output aria-label={t("quantity")}>{row.quantity}</output><Button type="button" variant="ghost" aria-label={t("increase", { name: line.name })} disabled={row.quantity >= available} onClick={() => changeLine(line.order_line_id, { quantity: row.quantity + 1 }, true)}>+</Button></div>
              <label className="block space-y-2 type-body-sm"><span>{t("reason")}</span><NativeSelect aria-label={t("reason")} value={row.reason} aria-describedby={errors[line.order_line_id] ? `line-error-${line.order_line_id}` : undefined} onChange={e => changeLine(line.order_line_id, { reason: e.target.value as ReturnReason }, true)}><option value="">{t("chooseReason")}</option>{line.allowed_reason_codes.map(reason => <option key={reason} value={reason}>{t(`reasons.${reason}`)}</option>)}</NativeSelect></label>
              <label className="block space-y-2 type-body-sm"><span>{t("notes")}</span><Textarea aria-describedby={errors[line.order_line_id] ? `line-error-${line.order_line_id}` : undefined} maxLength={500} value={row.note} onChange={e => changeLine(line.order_line_id, { note: e.target.value })} /></label>
            </div> : null}
            <div hidden={!chosen}><ReturnEvidenceInput onSessionLoss={() => { setBank({ iban: "", account_holder: "" }); command.current = null; setSessionLost(true); setConfirmed(false); setNotice("sessionLost"); }} order={context.order_number} line={line.order_line_id} disabled={locked || !chosen} onChange={(evidence, unresolved) => changeLine(line.order_line_id, { evidence, unresolved })} /></div>
            {line.is_personalized ? <p className="rounded-md bg-gray-50 p-3 type-caption">{t("personalized")}</p> : null}
            {errors[line.order_line_id] ? <p id={`line-error-${line.order_line_id}`} role="alert" className="type-body-sm text-red-600">{t(errors[line.order_line_id])}</p> : null}
          </section>;
        })}
      </fieldset>
      <aside className="space-y-5 rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-6" aria-label={t("summary")}>
        <h2 className="type-label font-bold">{t("summary")}</h2>
        <div aria-live="polite" aria-busy={quoting} className="min-h-24 space-y-3">
          {quoting ? <p>{t("quoting")}</p> : null}
          {quote && quoteMatches(quote, context, draft) ? <>{quote.lines.map(l => <div key={l.order_line_id} className="flex justify-between gap-3 type-body-sm"><span>{context.lines.find(h => h.order_line_id === l.order_line_id)?.name} × {l.quantity}<small className="block text-gray-500">{t(`reasons.${selected.find(s => s.order_line_id === l.order_line_id)!.reason_code}`)}</small></span><bdi>{money(l.amount)}</bdi></div>)}<p className="flex justify-between gap-3 border-t border-gray-200 pt-4 type-body-sm font-bold"><span>{t("estimated")}</span><bdi>{money(quote.amount)}</bdi></p><p className="type-caption text-gray-500">{t("quotedAt", { time: new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(new Date(quote.quoted_at)) })}</p></> : !quoting ? <p className="type-body-sm text-gray-500">{t(quoteFailed ? "quoteFailed" : "selectForQuote")}</p> : null}
        </div>
        {quoteFailed ? <Button type="button" variant="outline" disabled={locked || quoting || !selected.length} onClick={() => void getQuote()}>{t("retryQuote")}</Button> : null}
        <p className="rounded-md bg-gray-50 p-3 type-caption">{t("estimateNotice")}</p><p className="type-caption">{t("feesNotice")}</p>
        {quote ? <p className="type-caption">{t(`feeEligibility.${quote.fees_eligibility}`)}</p> : null}
        <h3 className="type-body-sm font-bold">{t("method")}</h3><p className="rounded-md bg-gray-50 p-3 type-body-sm">{context.refund_method.kind === "bank_transfer" ? t("bankTransfer") : [context.refund_method.provider_label ?? t("originalPayment"), context.refund_method.masked_destination].filter(Boolean).join(" ")}</p>
        {context.refund_method.kind === "bank_transfer" ? <fieldset disabled={locked} className="space-y-3"><legend className="sr-only">{t("bankTransfer")}</legend><label className="block space-y-2 type-body-sm"><span>{t("iban")}</span><Input dir="ltr" autoComplete="off" value={bank.iban} maxLength={34} aria-invalid={!!errors.iban} aria-describedby={errors.iban ? "return-iban-error" : undefined} onChange={e => { invalidate(); setBank({ ...bank, iban: e.target.value }); }} /></label>{errors.iban ? <p id="return-iban-error" role="alert">{t(errors.iban)}</p> : null}<label className="block space-y-2 type-body-sm"><span>{t("holder")}</span><Input autoComplete="off" value={bank.account_holder} maxLength={70} aria-invalid={!!errors.holder} aria-describedby={errors.holder ? "return-holder-error" : undefined} onChange={e => { invalidate(); setBank({ ...bank, account_holder: e.target.value }); }} /></label>{errors.holder ? <p id="return-holder-error" role="alert">{t(errors.holder)}</p> : null}</fieldset> : null}
        <label className="flex items-start gap-3 type-body-sm"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-black" checked={confirmed} disabled={locked || !quoteMatches(quote, context, draft)} onChange={e => { const next = validateReturnDraft(context, draft, bank); if (Object.keys(next).length) { report(next); return; } setConfirmed(e.target.checked); }} />{t("confirm")}</label>
        <Button type="submit" className="w-full" size="lg" loading={pending} disabled={sessionLost || (!ambiguous && (!confirmed || !quoteMatches(quote, context, draft)))}>{t(ambiguous ? "retrySubmission" : "submit")}</Button>
        {context.policy.review_business_days !== null ? <p className="text-center type-caption text-gray-500">{t("reviewDays", { days: context.policy.review_business_days })}</p> : null}
      </aside>
    </div>
  </form>;
}
