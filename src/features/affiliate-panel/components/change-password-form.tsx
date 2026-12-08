"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { Locale } from "next-intl";

import { Button } from "@/components/ui/button";
import { FieldFeedback } from "@/components/ui/field";
import { InputField } from "@/components/ui/input";
import { changeAffiliatePassword } from "@/features/affiliate-panel/actions/change-affiliate-password";
import { affiliateStepPath } from "@/features/affiliate-panel/utils/affiliate-next-step";
import { validateAffiliatePassword } from "@/features/affiliate-panel/utils/validate-affiliate-password";
import { useRouter } from "@/i18n/navigation";

type PasswordCopy = {
  password: string;
  confirmation: string;
  rules: string;
  mismatch: string;
  submit: string;
  submitting: string;
  unavailable: string;
  sessionExpired: string;
};

export function ChangePasswordForm({ copy, locale }: { copy: PasswordCopy; locale: Locale }) {
  const router = useRouter();
  const [values, setValues] = useState({ password: "", passwordConfirmation: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateAffiliatePassword(values.password, values.passwordConfirmation);
    if (!validation.ok) {
      setErrors(Object.fromEntries(validation.fields.map((field) => [field, field === "password" ? copy.rules : copy.mismatch])));
      return;
    }
    setErrors({});
    setFormError(undefined);
    startTransition(async () => {
      try {
        const result = await changeAffiliatePassword(values, locale);
        if (!result.ok) {
          if (result.error.code === "unauthorized") {
            router.replace({ pathname: "/affiliate/login", query: { state: "session-expired" } });
            return;
          }
          if (result.error.fields) {
            setErrors(Object.fromEntries(result.error.fields.map((field) => [field, field === "password" ? copy.rules : copy.mismatch])));
          }
          setFormError(result.error.message ?? copy.unavailable);
          return;
        }
        router.replace(affiliateStepPath(result.nextStep));
      } catch {
        setFormError(copy.unavailable);
      }
    });
  }

  return (
    <form method="post" className="flex flex-col gap-4" noValidate onSubmit={submit}>
      <fieldset className="contents" disabled={pending}>
        <InputField
          id="affiliate-new-password"
          name="password"
          type="password"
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
          }}
        />
        <InputField
          id="affiliate-password-confirmation"
          name="passwordConfirmation"
          type="password"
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
          }}
        />
        <FieldFeedback role="alert" reserve={[copy.unavailable, copy.sessionExpired]}>{formError}</FieldFeedback>
        <Button className="mt-2 w-full" size="lg" type="submit" loading={pending} loadingLabel={copy.submitting}>
          {copy.submit}
        </Button>
      </fieldset>
    </form>
  );
}
