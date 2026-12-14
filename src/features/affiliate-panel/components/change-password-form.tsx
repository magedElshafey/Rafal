"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import type { Locale } from "next-intl";

import { Button } from "@/components/ui/button";
import { FieldFeedback } from "@/components/ui/field";
import { PasswordInputField } from "@/components/ui/password-input-field";
import { changeAffiliatePassword } from "@/features/affiliate-panel/actions/change-affiliate-password";
import { updateAffiliatePassword } from "@/features/affiliate-panel/actions/update-affiliate-password";
import { affiliateStepPath } from "@/features/affiliate-panel/utils/affiliate-next-step";
import { validateAffiliatePassword } from "@/features/affiliate-panel/utils/validate-affiliate-password";
import { useRouter } from "@/i18n/navigation";

type PasswordCopy = {
  current: string;
  required: string;
  password: string;
  confirmation: string;
  rules: string;
  mismatch: string;
  submit: string;
  submitting: string;
  unavailable: string;
  sessionExpired: string;
  invalidInput: string;
  rateLimited: string;
  success: string;
  showPassword: string;
  hidePassword: string;
};

export function ChangePasswordForm({ copy, locale, mode }: { copy: PasswordCopy; locale: Locale; mode: "mandatory" | "normal" }) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [values, setValues] = useState({ currentPassword: "", password: "", passwordConfirmation: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [formError, setFormError] = useState<string>();
  const [success, setSuccess] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const validation = validateAffiliatePassword(values.password, values.passwordConfirmation);
    const nextErrors: typeof errors = {};
    if (mode === "normal" && !values.currentPassword) nextErrors.currentPassword = copy.required;
    if (!validation.ok) {
      for (const field of validation.fields) nextErrors[field] = field === "password" ? copy.rules : copy.mismatch;
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setFormError(undefined);
      setSuccess(false);
      return;
    }
    setErrors({});
    setFormError(undefined);
    setSuccess(false);
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = mode === "mandatory"
          ? await changeAffiliatePassword(values, locale)
          : await updateAffiliatePassword(values, locale);
        if (!result.ok) {
          if (result.error.code === "unauthorized") {
            router.replace({ pathname: "/affiliate/login", query: { state: "session-expired" } });
            return;
          }
          if (result.error.fields) {
            setErrors(Object.fromEntries(result.error.fields.map((field) => [field, field === "currentPassword" ? copy.required : field === "password" ? copy.rules : copy.mismatch])));
          }
          setFormError(result.error.code === "rate-limited" ? copy.rateLimited
            : result.error.code === "invalid-input" ? copy.invalidInput : copy.unavailable);
          return;
        }
        if (mode === "mandatory" || result.nextStep !== null) {
          router.replace(affiliateStepPath(result.nextStep));
          return;
        }
        setValues({ currentPassword: "", password: "", passwordConfirmation: "" });
        setSuccess(true);
      } catch {
        setFormError(copy.unavailable);
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <form method="post" className="flex flex-col gap-4" noValidate onSubmit={submit}>
      <fieldset className="contents" disabled={pending}>
        {mode === "normal" && <PasswordInputField
          id="affiliate-current-password"
          name="currentPassword"
          showPasswordLabel={copy.showPassword}
          hidePasswordLabel={copy.hidePassword}
          autoComplete="current-password"
          dir="ltr"
          required
          label={copy.current}
          error={errors.currentPassword}
          feedbackMessages={[copy.required]}
          value={values.currentPassword}
          onChange={(event) => {
            setValues((current) => ({ ...current, currentPassword: event.target.value }));
            setErrors((current) => ({ ...current, currentPassword: undefined }));
            setFormError(undefined);
            setSuccess(false);
          }}
        />}
        <PasswordInputField
          id="affiliate-new-password"
          name="password"
          showPasswordLabel={copy.showPassword}
          hidePasswordLabel={copy.hidePassword}
          autoComplete="new-password"
          dir="ltr"
          required
          label={copy.password}
          helperText={!errors.password ? copy.rules : undefined}
          error={errors.password}
          feedbackMessages={[copy.rules]}
          value={values.password}
          onChange={(event) => {
            setValues((current) => ({ ...current, password: event.target.value }));
            setErrors((current) => ({ ...current, password: undefined }));
            setFormError(undefined);
            setSuccess(false);
          }}
        />
        <PasswordInputField
          id="affiliate-password-confirmation"
          name="passwordConfirmation"
          showPasswordLabel={copy.showPassword}
          hidePasswordLabel={copy.hidePassword}
          autoComplete="new-password"
          dir="ltr"
          required
          label={copy.confirmation}
          error={errors.passwordConfirmation}
          feedbackMessages={[copy.mismatch]}
          value={values.passwordConfirmation}
          onChange={(event) => {
            setValues((current) => ({ ...current, passwordConfirmation: event.target.value }));
            setErrors((current) => ({ ...current, passwordConfirmation: undefined }));
            setFormError(undefined);
            setSuccess(false);
          }}
        />
        <FieldFeedback role="alert" reserve={[copy.unavailable, copy.sessionExpired]}>{formError}</FieldFeedback>
        {success && <p role="status" className="type-body-sm text-gray-700">{copy.success}</p>}
        <Button className="mt-2 w-full" size="lg" type="submit" loading={pending} loadingLabel={copy.submitting}>
          {copy.submit}
        </Button>
      </fieldset>
    </form>
  );
}
