"use client";

import { useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { reconcileAffiliatePayout, requestAffiliatePayout } from "../actions/affiliate-payouts";
import { affiliateStepPath } from "../utils/affiliate-next-step";
import { validateAffiliatePayout, type PayoutErrors, type PayoutField } from "../utils/affiliate-payout-validation";

type Feedback = Exclude<
  Awaited<ReturnType<typeof requestAffiliatePayout | typeof reconcileAffiliatePayout>>["kind"],
  "onboarding" | "signIn"
>;

export function AffiliatePayoutForm({ affiliateId, available, minimum, beneficiary, knownIds, eligible, decimals, currency }: {
  affiliateId: number;
  available?: string;
  minimum: string;
  beneficiary: string;
  knownIds: number[];
  eligible: boolean;
  decimals: number;
  currency: string;
}) {
  const t = useTranslations("AffiliatePanel.payouts");
  const locale = useLocale();
  const router = useRouter();
  const ibanRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const [pending, setPending] = useState<"submit" | "review">();
  const [feedback, setFeedback] = useState<Feedback>();
  const [fields, setFields] = useState<PayoutErrors>({});
  const [unresolved, setUnresolved] = useState<readonly number[]>();
  const blocked = available === undefined || !eligible || pending !== undefined || unresolved !== undefined || feedback === "created";

  function routeAccess(result: Awaited<ReturnType<typeof requestAffiliatePayout | typeof reconcileAffiliatePayout>>) {
    if (result.kind === "signIn") {
      router.replace({ pathname: "/affiliate/login", query: { state: "panel-session-rejected" } });
      return true;
    }
    if (result.kind === "onboarding") {
      router.replace(affiliateStepPath(result.nextStep));
      return true;
    }
    return false;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || blocked) return;
    const form = new FormData(event.currentTarget);
    const input = {
      amount: String(form.get("amount") ?? ""),
      beneficiary_name: String(form.get("beneficiary_name") ?? ""),
      iban: ibanRef.current?.value ?? "",
      save_bank_details: form.get("save_bank_details") === "on",
    };
    const errors = validateAffiliatePayout(input, minimum, available, decimals);
    setFields(errors);
    if (Object.keys(errors).length) {
      setFeedback("validation");
      return;
    }
    inFlight.current = true;
    setPending("submit");
    setFeedback(undefined);
    if (ibanRef.current) ibanRef.current.value = "";

    try {
      const result = await requestAffiliatePayout(input, locale, affiliateId);
      if (result.kind === "signIn" || result.kind === "onboarding") {
        routeAccess(result);
        return;
      }
      setFeedback(result.kind);
      if (result.kind === "validation") setFields(result.fields);
      if (result.kind === "uncertain") setUnresolved(result.knownIds);
      if (["conflict", "pending", "negative", "ineligible", "accountChanged"].includes(result.kind)) {
        setUnresolved(knownIds);
      }
      if (result.kind === "created") router.refresh();
    } catch {
      // A lost Server Action response leaves the POST outcome unknown as well.
      setFeedback("uncertain");
      setUnresolved(knownIds);
    } finally {
      setPending(undefined);
      inFlight.current = false;
    }
  }

  async function review() {
    if (inFlight.current || !unresolved) return;
    inFlight.current = true;
    setPending("review");
    try {
      const result = await reconcileAffiliatePayout(locale, affiliateId, unresolved);
      if (result.kind === "signIn" || result.kind === "onboarding") {
        routeAccess(result);
        return;
      }
      setFeedback(result.kind);
      // A history snapshot cannot establish that an earlier POST failed.
      router.refresh();
    } catch {
      setFeedback("unavailable");
    } finally {
      setPending(undefined);
      inFlight.current = false;
    }
  }

  function fieldError(field: PayoutField) {
    const error = fields[field];
    return error ? t(`fields.${error === "invalid" ? field : error}`, { decimals }) : undefined;
  }

  if (available === undefined && !feedback && !unresolved) return null;

  return (
    <section className="space-y-4 rounded-lg border border-border bg-background p-4 sm:p-6">
      <h2 className="text-h3">{t("requestTitle")}</h2>
      {!eligible && !feedback ? <p role="status">{t("feedback.ineligible")}</p> : null}
      {feedback ? (
        <p role={feedback === "created" || feedback === "reviewed" ? "status" : "alert"} className="rounded-md bg-gold-50 p-3 type-body">
          {t(`feedback.${feedback}`)}
        </p>
      ) : null}
      {unresolved ? (
        <Button variant="outline" onClick={() => void review()} loading={pending === "review"} loadingLabel={t("reviewing")}>
          {t("review")}
        </Button>
      ) : null}
      <form method="post" noValidate onSubmit={submit}>
        <fieldset disabled={blocked} className="grid gap-4 sm:grid-cols-2">
          <InputField id="payout-amount" name="amount" label={t("amount", { currency })} defaultValue={eligible ? available : ""} dir="ltr"
            inputMode="decimal" autoComplete="off" maxLength={67} required error={fieldError("amount")} />
          <InputField id="payout-beneficiary" name="beneficiary_name" label={t("beneficiary")} defaultValue={beneficiary}
            autoComplete="off" required error={fieldError("beneficiary_name")} />
          <InputField id="payout-iban" ref={ibanRef} label={t("iban")} autoComplete="off" autoCapitalize="characters"
            spellCheck={false} dir="ltr" maxLength={42} required error={fieldError("iban")} />
          <div className="flex items-center gap-3 sm:col-span-2">
            <Checkbox id="payout-save-details" name="save_bank_details" value="on" disabled={blocked} />
            <label htmlFor="payout-save-details" className="type-body">{t("saveDetails")}</label>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={blocked} loading={pending === "submit"} loadingLabel={t("submitting")}>
              {t("submit")}
            </Button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
