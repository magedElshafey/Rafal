"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";
import { Field, FieldLabel, FieldFeedback } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Link } from "@/i18n/navigation";
import { applyToProgramme } from "../actions/apply-to-programme";
import { affiliatePlatforms, affiliateFollowers, type ApplicationErrors, type ApplicationResult } from "../types/affiliate-application.types";
import type { AffiliateProgram } from "../types/affiliate-program.types";
import { validateAffiliateApplication } from "../utils/validate-affiliate-application";

type Profile = { name: string; phone: string; email: string };

export function ProgrammeExperience({ programme: initial, profile, termsReady }: {
  programme: AffiliateProgram; profile: Profile | null; termsReady: boolean;
}) {
  const t = useTranslations("AffiliateProgram");
  const format = useFormatter();
  const locale = useLocale();
  const [result, setResult] = useState<ApplicationResult | null>(null);
  const [reapply, setReapply] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<ApplicationErrors>({});
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const programme = result?.programme ?? initial;
  const application = programme.myApplication;
  const approved = programme.isAffiliate || application?.status === "approved";
  // A read after an uncertain POST is only a snapshot, not proof it failed.
  // Require an intentional refresh before retrying, including after rate limits.
  const blockedResult = result && ["rateLimited", "reconciled", "uncertain", "unauthorized", "closed", "conflict", "termsUnavailable", "unavailable"].includes(result.kind);
  const canApply = profile && programme.accepting && programme.showJoinLink && !approved
    && (!application || (application.status === "rejected" && reapply)) && !blockedResult;
  const currentTerms = termsReady && programme.termsPage?.id === initial.termsPage?.id && programme.termsPage?.slug === initial.termsPage?.slug;

  function focusError() {
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !canApply || !currentTerms) return;
    const data = new FormData(event.currentTarget);
    const validation = validateAffiliateApplication({
      ...Object.fromEntries(data), other_accounts: data.getAll("other_accounts"), terms_accepted: accepted,
    });
    if (!validation.ok) {
      setErrors(Object.fromEntries(validation.fields.map(field => [field, t(`validation.${field}`)])));
      focusError();
      return;
    }
    inFlight.current = true;
    setErrors({});
    startTransition(async () => {
      try {
        const next = await applyToProgramme(validation.input, locale, initial.termsPage);
        setResult(next);
        setErrors(next.fieldErrors ?? {});
        if (next.kind === "validation") focusError();
      } catch {
        // A lost action response may hide a successful POST. A fresh page read
        // is required before another application can be sent.
        setResult({ kind: "uncertain" });
      } finally { inFlight.current = false; }
    });
  }

  return <section className="space-y-6 rounded-lg border border-border bg-background p-5 sm:p-8">
    <h2 className="text-h3 font-bold">{t("application")}</h2>
    <div aria-live="polite" aria-atomic="true" className="space-y-3">
      {!programme.accepting && <p>{t("closed")}</p>}
      {approved ? <p>{t("approved")}</p> : application && <>
        <p className="font-medium">{t(application.status)}</p>
        <p>{t("submitted", { date: format.dateTime(new Date(application.createdAt), { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Riyadh" }) })}</p>
        {application.status === "rejected" && application.rejectionReason && <p className="whitespace-pre-wrap break-words">{application.rejectionReason}</p>}
      </>}
      {result && <p role={result.kind === "validation" ? "alert" : "status"}>{result.message ?? t(`feedback.${result.kind}`)}</p>}
    </div>
    {(!profile || result?.kind === "unauthorized") && <Link className="inline-block underline focus-visible:ring-2 focus-visible:ring-ring" href="/login?returnTo=/affiliate-program">{t("login")}</Link>}
    {blockedResult && result?.kind !== "unauthorized" && <Button onClick={() => window.location.reload()}>{t("refresh")}</Button>}
    {profile && programme.accepting && !approved && application?.status === "rejected" && programme.showJoinLink && !reapply && !blockedResult &&
      <Button onClick={() => setReapply(true)}>{t("reapply")}</Button>}
    {profile && !application && !approved && programme.accepting && !programme.showJoinLink && <p>{t("unavailable")}</p>}
    {canApply && !currentTerms && <p role="status">{t("missingTerms")}</p>}
    {canApply && currentTerms && <form ref={formRef} method="post" onSubmit={submit} noValidate className="space-y-5">
      <p className="type-body-sm text-gray-600">{t("required")}</p>
      <fieldset disabled={busy} className="space-y-5">
        <legend className="sr-only">{t("application")}</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <InputField id="affiliate-name" label={t("name")} value={profile.name} readOnly />
          <InputField id="affiliate-phone" label={t("phone")} value={profile.phone} readOnly dir="ltr" />
        </div>
        <InputField id="affiliate-email" name="email" type="email" autoComplete="email" dir="ltr" required label={t("fields.email")} defaultValue={profile.email} error={errors.email} />
        <Field><FieldLabel htmlFor="affiliate-platform">{t("fields.platform")}</FieldLabel>
          <NativeSelect id="affiliate-platform" name="platform" required defaultValue="" invalid={Boolean(errors.platform)} aria-describedby="platform-error">
            <option value="" disabled>{t("choose")}</option>{affiliatePlatforms.map(value => <option key={value} value={value}>{t(`platforms.${value}`)}</option>)}
          </NativeSelect><FieldFeedback id="platform-error">{errors.platform}</FieldFeedback></Field>
        <InputField id="affiliate-handle" name="account_handle" label={t("fields.account_handle")} required minLength={2} maxLength={200} error={errors.account_handle} />
        <Field><FieldLabel htmlFor="affiliate-followers">{t("fields.followers_range")}</FieldLabel>
          <NativeSelect id="affiliate-followers" name="followers_range" required defaultValue="" invalid={Boolean(errors.followers_range)} aria-describedby="followers-error">
            <option value="" disabled>{t("choose")}</option>{affiliateFollowers.map(value => <option key={value} value={value}>{t(`followers.${value}`)}</option>)}
          </NativeSelect><FieldFeedback id="followers-error">{errors.followers_range}</FieldFeedback></Field>
        {[0, 1, 2].map(index => <InputField key={index} id={`affiliate-other-${index}`} name="other_accounts" label={t("otherAccount", { number: index + 1 })} maxLength={200} error={index === 0 ? errors.other_accounts : undefined} />)}
        <Field><FieldLabel htmlFor="affiliate-plan">{t("fields.promotion_plan")}</FieldLabel>
          <Textarea id="affiliate-plan" name="promotion_plan" maxLength={500} rows={4} aria-invalid={Boolean(errors.promotion_plan) || undefined} aria-describedby="plan-error" />
          <FieldFeedback id="plan-error">{errors.promotion_plan}</FieldFeedback></Field>
        <InputField id="affiliate-code" name="suggested_code" label={t("fields.suggested_code")} maxLength={20} dir="ltr" error={errors.suggested_code} />
        <Field><div className="flex items-start gap-3">
          <Checkbox id="affiliate-consent" checked={accepted} onCheckedChange={value => setAccepted(value === true)} aria-required="true" aria-invalid={Boolean(errors.terms_accepted) || undefined} aria-describedby="consent-error" />
          <FieldLabel htmlFor="affiliate-consent">{t("consent")} <a className="underline" href="#affiliate-terms">{t("readTerms")}</a></FieldLabel>
        </div><FieldFeedback id="consent-error">{errors.terms_accepted}</FieldFeedback></Field>
        <Button type="submit" loading={busy} loadingLabel={t("submitting")}>{t("submit")}</Button>
      </fieldset>
    </form>}
  </section>;
}
