"use client";
import { formatOrderMoney } from "@/features/orders/utils/order-formatters";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import {
  faultReasons,
  isCustomerReturn,
  type Eligibility,
  type Estimate,
  type Selection,
} from "../api/laravel-returns";
import {
  loadCustomerHistory,
  loadReturnContext,
  quoteCustomerReturn,
} from "../server/partial-return-actions";
import { ReturnEvidenceInput } from "./return-evidence-input";

type Draft = { quantity: number; reason: string; notes: string; files: File[] };
const empty: Draft = { quantity: 0, reason: "", notes: "", files: [] };
export function PartialReturnForm({
  initial,
  order,
}: {
  initial: Eligibility;
  order: string;
}) {
  const locale = useLocale(),
    t = useTranslations("Account.partialReturns"),
    router = useRouter();
  const [context, setContext] = useState(initial),
    [rows, setRows] = useState<Record<number, Draft>>({});
  const [quote, setQuote] = useState<{ key: string; data: Estimate } | null>(
      null,
    ),
    [quoteFailed, setQuoteFailed] = useState(false);
  const [revision, setRevision] = useState(0),
    [confirmed, setConfirmed] = useState(false),
    [pending, setPending] = useState(false);
  const [locked, setLocked] = useState(false),
    [notice, setNotice] = useState(""),
    busy = useRef(false);
  const [invalidLines, setInvalidLines] = useState<number[]>([]);
  const lines = context.lines.filter((line) => line.returnable > 0);
  const selected = lines.filter(
    (line) => rows[line.order_item_id]?.quantity > 0,
  );
  const key = JSON.stringify(
    selected.map(({ order_item_id }) => ({
      order_item_id,
      quantity: rows[order_item_id].quantity,
    })),
  );
  const estimate = quote?.key === key ? quote.data : null;
  const canRequest = context.can_request && !locked;
  function edit(id: number, change: Partial<Draft>) {
    setRows((old) => ({ ...old, [id]: { ...(old[id] ?? empty), ...change } }));
    setConfirmed(false);
    setNotice("");
    setInvalidLines([]);
  }
  useEffect(() => {
    if (key === "[]" || !canRequest) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await quoteCustomerReturn(
          locale,
          order,
          JSON.parse(key) as Selection[],
        );
        if (!active) return;
        if (result.ok) {
          setQuote({ key, data: result.data });
          setQuoteFailed(false);
        } else {
          setQuote(null);
          setQuoteFailed(true);
          if ([401, 403].includes(result.status)) {
            setLocked(true);
            setRows({});
            setNotice("sessionLost");
          }
        }
      } catch {
        if (active) {
          setQuote(null);
          setQuoteFailed(true);
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [canRequest, key, locale, order, revision]);
  const base = "/account/orders/" + encodeURIComponent(order);
  async function submit() {
    if (
      busy.current ||
      !canRequest ||
      !confirmed ||
      !estimate ||
      !selected.length
    )
      return;
    const body = new FormData();
    for (const [index, line] of selected.entries()) {
      const row = rows[line.order_item_id];
      if (
        row.quantity > line.returnable ||
        !line.allowed_reasons.some((r) => r.value === row.reason)
      ) {
        setNotice("reasonRequired");
        return;
      }
      if (faultReasons.has(row.reason) && !row.files.length) {
        setNotice("evidenceRequired");
        return;
      }
      const prefix = "lines[" + index + "]";
      body.set(prefix + "[order_item_id]", String(line.order_item_id));
      body.set(prefix + "[quantity]", String(row.quantity));
      body.set(prefix + "[reason]", row.reason);
      if (row.notes.trim()) body.set(prefix + "[notes]", row.notes.trim());
      for (const file of row.files) body.append(prefix + "[photos][]", file);
    }
    busy.current = true;
    setPending(true);
    setNotice("");
    try {
      const response = await fetch(
        "/api/orders/" + encodeURIComponent(order) + "/returns",
        { method: "POST", headers: { "Accept-Language": locale }, body },
      );
      if (response.ok) {
        const record = await response.json();
        if (!isCustomerReturn(record) || record.order_number !== order)
          throw new Error("Invalid acknowledgement");
        setLocked(true);
        setRows({});
        router.replace(base + "/returns/" + record.id + "/submitted");
        return;
      }
      if (response.status === 408 || response.status >= 500)
        throw new Error("Uncertain acknowledgement");
      setConfirmed(false);
      if ([401, 403].includes(response.status)) {
        setRows({});
        setLocked(true);
        setNotice("sessionLost");
        return;
      }
      if (response.status === 409) {
        setQuote(null);
        const fresh = await loadReturnContext(locale, order);
        if (fresh.ok) {
          setContext(fresh.data);
          setRows({});
        } else setLocked(true);
        setNotice("changed");
        return;
      }
      if (response.status === 422) {
        const detail = await response.json().catch(() => null);
        setInvalidLines(
          (Array.isArray(detail?.fields) ? detail.fields : []).flatMap(
            (field: string) => {
              const index = Number(field.split(".")[1]);
              return selected[index] ? [selected[index].order_item_id] : [];
            },
          ),
        );
      }
      setNotice(response.status === 413 ? "fileLimit" : "validationFailed");
    } catch {
      setLocked(true);
      setConfirmed(false);
      setNotice("checkHistory");
      const history = await loadCustomerHistory(locale, order).catch(
        () => null,
      );
      if (
        history?.ok &&
        history.data.some((r) =>
          ["requested", "approved", "partially_approved", "received"].includes(
            r.status.value,
          ),
        )
      )
        router.replace(base + "#returns");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1 className="text-h2 font-bold">{t("title", { order })}</h1>
      <p>{t("intro")}</p>
      {context.window_ends_at && (
        <p>
          {t("deadline", {
            date: new Date(context.window_ends_at).toLocaleDateString(locale, {
              timeZone: "Asia/Riyadh",
            }),
          })}
        </p>
      )}
      {!context.can_request && (
        <p role="status">{context.blocked_reason || t("unavailable")}</p>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.45fr)]">
        <fieldset
          disabled={!canRequest || pending}
          className="min-w-0 space-y-6 rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-7"
        >
          <legend>{t("choose")}</legend>
          {!!lines.length && (
            <label>
              <input
                type="checkbox"
                checked={lines.every(
                  (l) => rows[l.order_item_id]?.quantity === l.returnable,
                )}
                onChange={(e) => {
                  setRows(
                    e.target.checked
                      ? Object.fromEntries(
                          lines.map((l) => [
                            l.order_item_id,
                            {
                              ...(rows[l.order_item_id] ?? empty),
                              quantity: l.returnable,
                            },
                          ]),
                        )
                      : {},
                  );
                  setConfirmed(false);
                  setQuote(null);
                }}
              />{" "}
              {t("selectAll")}
            </label>
          )}
          {lines.map((line) => {
            const id = line.order_item_id,
              row = rows[id] ?? empty;
            return (
              <section
                key={id}
                className="space-y-3 border-t border-gray-200 pt-4"
              >
                <label className="flex items-start gap-3 rounded-lg border border-gray-200 p-4">
                  <input
                    type="checkbox"
                    checked={row.quantity > 0}
                    onChange={(e) => {
                      edit(
                        id,
                        e.target.checked
                          ? { quantity: line.returnable }
                          : empty,
                      );
                      setQuote(null);
                    }}
                  />
                  {line.image_url && (
                    <Image
                      src={line.image_url}
                      width={64}
                      height={64}
                      alt=""
                      className="size-16 rounded-md object-cover"
                    />
                  )}
                  <span className="type-body-sm font-bold">
                    {line.product_name}
                  </span>
                </label>
                {invalidLines.includes(id) && (
                  <p role="alert">{t("lineInvalid")}</p>
                )}
                <p>
                  {Object.values(line.variant_attributes ?? {}).join(" · ")}
                </p>
                {line.engraving_text && (
                  <p>{t("engraving", { text: line.engraving_text })}</p>
                )}
                {line.engraved_notice && <p>{line.engraved_notice}</p>}
                <p>
                  {t("quantities", {
                    delivered: line.delivered,
                    available: line.returnable,
                  })}
                </p>
                <p>{t("unitPaid", { amount: line.unit_paid_amount })}</p>
                {row.quantity > 0 && (
                  <>
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={t("decrease", { name: line.product_name })}
                        disabled={row.quantity <= 1}
                        onClick={() => {
                          edit(id, { quantity: row.quantity - 1 });
                          setQuote(null);
                        }}
                      >
                        −
                      </Button>
                      <output aria-label={t("quantity")}>{row.quantity}</output>
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={t("increase", { name: line.product_name })}
                        disabled={row.quantity >= line.returnable}
                        onClick={() => {
                          edit(id, { quantity: row.quantity + 1 });
                          setQuote(null);
                        }}
                      >
                        +
                      </Button>
                    </div>
                    <label className="block">
                      {t("reason")}
                      <NativeSelect
                        required
                        value={row.reason}
                        onChange={(e) => edit(id, { reason: e.target.value })}
                      >
                        <option value="">{t("chooseReason")}</option>
                        {line.allowed_reasons.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </label>
                    <label className="block">
                      {t("optionalNotes")}
                      <Textarea
                        maxLength={500}
                        value={row.notes}
                        onChange={(e) => edit(id, { notes: e.target.value })}
                      />
                    </label>
                    <ReturnEvidenceInput
                      files={row.files}
                      onChange={(files) => edit(id, { files })}
                    />
                  </>
                )}
              </section>
            );
          })}
        </fieldset>
        <aside className="space-y-4 rounded-lg border border-gray-200 p-5">
          <h2 className="font-bold">{t("summary")}</h2>
          <div aria-live="polite">
            {estimate ? (
              <>
                <ul>
                  {estimate.lines.map((l) => (
                    <li key={l.order_item_id}>
                      {
                        lines.find((x) => x.order_item_id === l.order_item_id)
                          ?.product_name
                      }{" "}
                      × {l.units} ·{" "}
                      <bdi>
                        {formatOrderMoney(locale, l.amount, estimate.currency)}
                      </bdi>
                    </li>
                  ))}
                </ul>
                <dl>
                  {(
                    [
                      ["estimated", estimate.total],
                      ["vat", estimate.vat],
                      ["fees", estimate.fees],
                      ["feeVat", estimate.fees_vat],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="flex justify-between">
                      <dt>{t(label)}</dt>
                      <dd>
                        <bdi>
                          {formatOrderMoney(locale, value, estimate.currency)}
                        </bdi>
                      </dd>
                    </div>
                  ))}
                  <dt>{t("points")}</dt>
                  <dd>{estimate.points}</dd>
                  <dt>{t("method")}</dt>
                  <dd>{estimate.refund_method.label}</dd>
                </dl>
                {estimate.fees_note && <p>{t("conditionalFees")}</p>}
              </>
            ) : selected.length > 0 && canRequest ? (
              quoteFailed ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setQuoteFailed(false);
                    setRevision((r) => r + 1);
                  }}
                >
                  {t("retryQuote")}
                </Button>
              ) : (
                t("quoting")
              )
            ) : null}
          </div>
          <p>{t("estimateNotice")}</p>
          {Number.isSafeInteger(context.review_days) && (
            <p>{t("reviewDuration", { days: context.review_days })}</p>
          )}
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={!estimate || pending || !canRequest}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            {t("confirm")}
          </label>
          <Button
            type="submit"
            loading={pending}
            disabled={!canRequest || !confirmed || !estimate || pending}
          >
            {t("submit")}
          </Button>
          {notice && <p role="alert">{t(notice)}</p>}
          {locked && <Link href={base}>{t("viewOrder")}</Link>}
        </aside>
      </div>
    </form>
  );
}
