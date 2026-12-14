"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import type { Locale } from "next-intl";

import { Button } from "@/components/ui/button";
import { FieldFeedback } from "@/components/ui/field";
import { InputField } from "@/components/ui/input";
import { PasswordInputField } from "@/components/ui/password-input-field";
import { loginAffiliate } from "@/features/affiliate-panel/actions/login-affiliate";
import { affiliateStepPath } from "@/features/affiliate-panel/utils/affiliate-next-step";
import { useRouter } from "@/i18n/navigation";

type LoginCopy = {
  email: string;
  password: string;
  showPassword: string;
  hidePassword: string;
  submit: string;
  submitting: string;
  required: string;
  invalidEmail: string;
  invalidCredentials: string;
  rateLimited: string;
  unavailable: string;
};

export function AffiliateLoginForm({ copy, locale }: { copy: LoginCopy; locale: Locale }) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [values, setValues] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const errors: typeof fieldErrors = {};
    if (!values.email.trim()) errors.email = copy.required;
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      errors.email = copy.invalidEmail;
    }
    if (!values.password) errors.password = copy.required;
    setFieldErrors(errors);
    setFormError(undefined);
    if (Object.keys(errors).length) return;

    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await loginAffiliate(values, locale);
        if (!result.ok) {
          if (result.error.fields?.includes("email")) {
            setFieldErrors((current) => ({ ...current, email: copy.invalidEmail }));
          }
          if (result.error.fields?.includes("password")) {
            setFieldErrors((current) => ({ ...current, password: copy.required }));
          }
          setFormError(
            result.error.message ??
              (result.error.code === "invalid-credentials"
                ? copy.invalidCredentials
                : result.error.code === "rate-limited"
                  ? copy.rateLimited
                  : copy.unavailable),
          );
          return;
        }
        router.replace(affiliateStepPath(result.nextStep));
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
        <InputField
          id="affiliate-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          dir="ltr"
          required
          label={copy.email}
          value={values.email}
          error={fieldErrors.email}
          feedbackMessages={[copy.required, copy.invalidEmail]}
          onChange={(event) => {
            setValues((current) => ({ ...current, email: event.target.value }));
            setFieldErrors((current) => ({ ...current, email: undefined }));
            setFormError(undefined);
          }}
        />
        <PasswordInputField
          id="affiliate-password"
          name="password"
          showPasswordLabel={copy.showPassword}
          hidePasswordLabel={copy.hidePassword}
          autoComplete="current-password"
          dir="ltr"
          required
          label={copy.password}
          value={values.password}
          error={fieldErrors.password}
          feedbackMessages={[copy.required]}
          onChange={(event) => {
            setValues((current) => ({ ...current, password: event.target.value }));
            setFieldErrors((current) => ({ ...current, password: undefined }));
            setFormError(undefined);
          }}
        />
        <FieldFeedback role="alert" reserve={[copy.invalidCredentials, copy.rateLimited, copy.unavailable]}>
          {formError}
        </FieldFeedback>
        <Button className="mt-2 w-full" size="lg" type="submit" loading={pending} loadingLabel={copy.submitting}>
          {copy.submit}
        </Button>
      </fieldset>
    </form>
  );
}
