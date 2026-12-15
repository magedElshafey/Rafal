"use client";
import Image from "next/image";
import {
  formatOrderDate,
  formatOrderMoney,
} from "@/features/orders/utils/order-formatters";
import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/rafal-modal";
import { useRouter } from "@/i18n/navigation";
import type { CustomerReturn } from "../api/laravel-returns";
import {
  cancelCustomerReturn,
  loadCustomerHistory,
} from "../server/partial-return-actions";

function RefundDetails({
  refund,
}: {
  refund: NonNullable<CustomerReturn["refund"]>;
}) {
  const t = useTranslations("Account.returnTracking"),
    locale = useLocale();
  const method = refund.method?.label?.trim();
  const timestamp = refund.refunded_at?.trim();
  const date =
    timestamp && Number.isFinite(Date.parse(timestamp))
      ? formatOrderDate(locale, timestamp)
      : null;
  return (
    <p>
      {t(method && date ? "refunded" : "recordedRefundAmount", {
        amount: formatOrderMoney(locale, refund.amount, refund.currency),
      })}{" "}
      · {method || t("refundMethodUnavailable")} ·{" "}
      {date || t("refundDateUnavailable")}
    </p>
  );
}

export function ReturnHistoryView({
  initial,
  order,
  guest = false,
  focusId,
}: {
  initial: CustomerReturn[];
  order: string;
  guest?: boolean;
  focusId?: number;
}) {
  const t = useTranslations("Account.returnTracking"),
    locale = useLocale(),
    router = useRouter();
  const [records, setRecords] = useState(initial),
    [target, setTarget] = useState<CustomerReturn | null>(null);
  const [pending, setPending] = useState(false),
    [notice, setNotice] = useState(""),
    [stale, setStale] = useState(false);
  const lock = useRef(false),
    trigger = useRef<HTMLButtonElement | null>(null);
  async function reload() {
    const fresh = await loadCustomerHistory(locale, order).catch(() => null);
    if (fresh?.ok) {
      setRecords(fresh.data);
      setStale(false);
      router.refresh();
      return fresh.data;
    }
    setStale(true);
    if (fresh && !fresh.ok && [401, 403].includes(fresh.status)) {
      setRecords([]);
      setNotice("denied");
    } else setNotice("loadFailed");
    return null;
  }
  async function cancel() {
    if (!target || guest || lock.current) return;
    lock.current = true;
    setPending(true);
    setStale(true);
    try {
      const result = await cancelCustomerReturn(
        locale,
        order,
        target.reference,
      ).catch(() => null);
      const refreshed = await reload();
      if (refreshed)
        setNotice(
          refreshed.some(
            (row) =>
              row.reference === target.reference &&
              row.status.value === "cancelled",
          )
            ? "cancelledNotice"
            : result?.status === 409
              ? "reviewConflict"
              : "cancelFailed",
        );
    } finally {
      lock.current = false;
      setPending(false);
      setTarget(null);
    }
  }
  return (
    <section
      id="returns"
      className="space-y-5 rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-7"
    >
      <h2 className="text-h4 font-bold">{t("title")}</h2>
      {!records.length && <p>{t("empty")}</p>}
      {records.map((r) => (
        <article
          key={r.id}
          id={"return-" + r.id}
          className={
            "scroll-mt-6 space-y-4 rounded-lg border p-4 sm:p-5 " +
            (focusId === r.id
              ? "border-gold-500 ring-2 ring-gold-500"
              : "border-gray-200")
          }
        >
          <header className="flex justify-between gap-2">
            <h3 className="type-body-sm font-bold">
              <bdi>{r.reference}</bdi>
            </h3>
            <span className="rounded-full bg-gray-100 px-3 py-1 type-caption">
              {r.status.label}
            </span>
          </header>
          {r.step_tracker && (
            <ol aria-label={t("progress")} className="grid grid-cols-4 gap-2">
              {(["submitted", "review", "received", "refunded"] as const).map(
                (key, i) => {
                  const step = r.step_tracker?.[key];
                  return (
                    step && (
                      <li
                        key={key}
                        className="space-y-2 text-center type-caption"
                      >
                        <span
                          aria-hidden
                          className={`mx-auto block size-3 rounded-full ${step.reached ? "bg-success" : "bg-gray-200"}`}
                        />
                        <span className="block">{t("steps." + i)}</span>
                        <span className="sr-only">
                          {t(step.reached ? "complete" : "notReached")}
                        </span>
                      </li>
                    )
                  );
                },
              )}
            </ol>
          )}
          {r.instructions && (
            <p>
              {t("instructions")}: {r.instructions}
            </p>
          )}
          {r.items?.map((item) => (
            <div
              key={item.order_item_id}
              className="flex gap-3 border-t border-gray-100 pt-3 type-body-sm"
            >
              {item.image_url && (
                <Image
                  src={item.image_url}
                  alt=""
                  width={56}
                  height={56}
                  className="size-14 rounded-md object-cover"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <strong>{item.product_name}</strong>
                <p>
                  {Object.values(item.variant_attributes ?? {}).join(" · ")}
                </p>
                {item.engraving_text && <p>{item.engraving_text}</p>}
                {item.photos
                  ?.filter((url) => /^https?:\/\//.test(url))
                  .map((url, i) => (
                    <a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block underline"
                    >
                      {t("photo", { number: i + 1 })}
                    </a>
                  ))}
                <p>
                  {t("requested", { count: item.qty_requested })}
                  {item.qty_approved != null &&
                    " · " + t("approved", { count: item.qty_approved })}
                  {item.qty_rejected != null &&
                    " · " + t("rejected", { count: item.qty_rejected })}
                </p>
                {item.reason?.label && <p>{item.reason.label}</p>}
                {item.notes && <p>{item.notes}</p>}
                {item.rejection_reason && <p>{item.rejection_reason}</p>}
              </div>
            </div>
          ))}
          {r.estimated_amount != null &&
            [
              "requested",
              "approved",
              "partially_approved",
              "received",
            ].includes(r.status.value) && (
              <p>{t("estimate", { amount: r.estimated_amount })}</p>
            )}
          {r.refund && <RefundDetails refund={r.refund} />}
          {!guest &&
            r.can_cancel === true &&
            r.status.value === "requested" && (
              <Button
                variant="outline"
                disabled={pending || stale}
                onClick={(e) => {
                  trigger.current = e.currentTarget;
                  setTarget(r);
                }}
              >
                {t("cancel")}
              </Button>
            )}
        </article>
      ))}
      {notice && <p role="status">{t(notice)}</p>}
      {stale && !pending && (
        <Button onClick={() => void reload()}>{t("refresh")}</Button>
      )}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open && !lock.current) setTarget(null);
        }}
        returnFocusRef={trigger}
        title={t("cancelTitle")}
        description={t("cancelDescription")}
        confirmLabel={t("confirmCancel")}
        cancelLabel={t("keep")}
        onConfirm={cancel}
        loading={pending}
        loadingLabel={t("cancelling")}
        dismissible={!pending}
        destructive
      />
    </section>
  );
}
