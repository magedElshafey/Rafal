"use client";

import { use, useEffect, useId } from "react";
import { useLocale } from "next-intl";
import { getStoreRoute } from "@/i18n/routing";
import { TabbyIcon, TamaraIcon, ApplePayIcon, BankIcon, CashIcon, MadaIcon, VisaIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckoutStepSection } from "@/features/checkout/components/checkout-step-section";
import type { CheckoutPaymentDiscovery } from "@/features/checkout/types/checkout.types";
import { canSelectCheckoutPayment, isCheckoutPaymentCode, type CheckoutPaymentCode } from "@/features/checkout/utils/checkout-payment-presentation";
import { cn } from "@/lib/utils";

export type CheckoutPaymentCopy = {
  title: string;
  notice: string;
  submissionNotice: string;
  chooseMethod: string;
  selectionUnavailable: string;
  loading: string;
  unavailable: string;
  empty: string;
  disabled: string;
  bnplUnavailable: string;
  bnplInstallments: string;
  bnplInstallmentAmount: string;
  methods: Partial<Record<CheckoutPaymentCode, { label: string; description: string }>>;
};

type Props = {
  copy: CheckoutPaymentCopy;
  step: string;
  selectedCode: CheckoutPaymentCode | null;
  selectionInvalid?: boolean;
  onSelect: (code: CheckoutPaymentCode, bnplAvailable?: boolean, label?: string) => void;
};

const icons = { card: MadaIcon, apple_pay: ApplePayIcon, apple: ApplePayIcon, bank: BankIcon, tap: VisaIcon, tabby: TabbyIcon, tamara: TamaraIcon, cod: CashIcon };

export function CheckoutPaymentLoading({ copy, step }: Pick<Props, "copy" | "step">) {
  return (
    <CheckoutStepSection id="checkout-payment" step={step} title={copy.title}>
      <div role="status" aria-busy="true" className="space-y-3">
        <span className="sr-only">{copy.loading}</span>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    </CheckoutStepSection>
  );
}

export function CheckoutPaymentSection({ copy, step, discovery, selectedCode, selectionInvalid = false, onSelect }: Props & { discovery: CheckoutPaymentDiscovery }) {
  const locale = useLocale();
  const id = useId();
  const methods = discovery.kind === "ready"
    ? discovery.methods.filter((method) => isCheckoutPaymentCode(method.code))
    : [];
  return (
    <CheckoutStepSection id="checkout-payment" step={step} title={copy.title}>
      <p id={`${id}-notice`} className="mb-4 type-body-sm text-gray-600">{copy.notice}</p>
      {discovery.kind === "unavailable" ? (
        <p role="status" className="type-body text-gray-600">{copy.unavailable}</p>
      ) : methods.length === 0 ? (
        <p role="status" className="type-body text-gray-600">{copy.empty}</p>
      ) : (
        <fieldset aria-describedby={`${id}-notice`}>
          <legend className="sr-only">{copy.title}</legend>
          {selectionInvalid ? <p role="alert" className="mb-3 type-body-sm text-destructive">{copy.selectionUnavailable}</p> : null}
          <div className="grid gap-3">
            {methods.map((method) => {
              const code = method.code;
              // COD requires amount-aware discovery and a verified guest continuation.
              const enabled = code !== "cod" && canSelectCheckoutPayment(code, true, method.bnpl === undefined || method.bnpl?.available === true);
              const selected = enabled && selectedCode === code;
              const Icon = code === "card" && getStoreRoute(locale).country !== "SA" ? VisaIcon : icons[code as keyof typeof icons] ?? icons[method.icon as keyof typeof icons] ?? BankIcon;
              const description = code === "cod" ? method.cod?.message || copy.disabled : method.bnpl === undefined ? copy.methods[code]?.description ?? "" :
                !enabled || method.bnpl === null ? method.bnpl?.reason || copy.bnplUnavailable :
                method.bnpl.instalment_amount === null
                  ? copy.bnplInstallments.replace("{count}", String(method.bnpl.instalments))
                  : copy.bnplInstallmentAmount.replace("{count}", String(method.bnpl.instalments)).replace("{amount}", method.bnpl.instalment_amount);
              const descriptionId = `${id}-${code}-description`;
              return (
                <label key={code} className={cn(
                  "flex items-center gap-3 rounded-md border p-4 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
                  selected ? "border-gold-500 bg-gold-50/40" : "border-gray-200",
                  enabled ? "cursor-pointer" : "cursor-not-allowed bg-gray-50",
                )}>
                  <input
                    type="radio" name={`${id}-payment-method`} value={code}
                    checked={selected} disabled={!enabled}
                    aria-describedby={descriptionId}
                    className="size-4 shrink-0 accent-gray-900"
                    onChange={() => { if (enabled) onSelect(code, method.bnpl === undefined || method.bnpl?.available === true, method.label); }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block type-body font-medium text-gray-1000">{method.label ?? copy.methods[code]?.label}</span>
                    <span id={descriptionId} className="mt-1 block type-caption text-gray-600">
                      {description}{!enabled && method.bnpl === undefined ? ` — ${copy.disabled}` : ""}
                    </span>
                  </span>
                  <Icon aria-hidden="true" className="h-6 w-10 shrink-0" />
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </CheckoutStepSection>
  );
}

export function CheckoutPaymentRead({ discovery, onSelectableDiscovery, ...props }: Props & {
  discovery: Promise<CheckoutPaymentDiscovery>;
  onSelectableDiscovery: (source: Promise<CheckoutPaymentDiscovery> | null) => void;
}) {
  const result = use(discovery);
  useEffect(() => {
    const selectable = result.kind === "ready" && result.methods.some(method =>
      method.code !== "cod" && canSelectCheckoutPayment(method.code, true, method.bnpl === undefined || method.bnpl?.available === true));
    onSelectableDiscovery(selectable ? discovery : null);
  }, [discovery, result, onSelectableDiscovery]);
  return <CheckoutPaymentSection {...props} discovery={result} />;
}
