"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import type { Locale } from "next-intl";

import { Button } from "@/components/ui/button";
import { FieldFeedback } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input";
import { completeProfile } from "@/features/auth/actions/complete-profile";
import { usePostAuthCartMerge } from "@/features/auth/hooks/use-post-auth-cart-merge";
import { useRouter } from "@/i18n/navigation";


export type CompleteProfileFormCopy = {
  firstName: string;
  firstNamePlaceholder: string;
  lastName: string;
  lastNamePlaceholder: string;
  terms: string;
  submit: string;
  submitting: string;
  required: string;
  invalidField: string;
  termsRequired: string;
  unavailable: string;
  rateLimited: string;
};

type CompleteProfileFormProps = {
  copy: CompleteProfileFormCopy;
  locale: Locale;
  returnTo: string;
};

type ProfileValues = { firstName: string; lastName: string };
type ProfileErrors = Partial<
  Record<keyof ProfileValues | "termsAccepted", "required" | "termsRequired" | "invalidField">
>;

export function CompleteProfileForm({
  copy,
  locale,
  returnTo,
}: CompleteProfileFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<ProfileValues>({
    firstName: "",
    lastName: "",
  });
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errorKeys, setErrors] = useState<ProfileErrors>({});
  const errors = {
    firstName: errorKeys.firstName ? copy[errorKeys.firstName] : undefined,
    lastName: errorKeys.lastName ? copy[errorKeys.lastName] : undefined,
    termsAccepted: errorKeys.termsAccepted ? copy[errorKeys.termsAccepted] : undefined,
  };
  const [formErrorKey, setFormError] = useState<"invalidField" | "rateLimited" | "unavailable">();
  const formError = formErrorKey ? copy[formErrorKey] : undefined;
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const { mergeAndContinue } = usePostAuthCartMerge(locale, returnTo);

  const updateValue = (field: keyof ProfileValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(undefined);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors: ProfileErrors = {};
    if (!values.firstName.trim()) nextErrors.firstName = "required";
    if (!values.lastName.trim()) nextErrors.lastName = "required";
    if (!termsAccepted) nextErrors.termsAccepted = "termsRequired";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    inFlight.current = true;
    setFormError(undefined);
    startTransition(async () => {
      try {
        const result = await completeProfile(
          { ...values, termsAccepted },
          locale,
        );
        if (!result.ok) {
          if (result.error.code === "unauthorized") {
            router.replace({
              pathname: "/login",
              query: { returnTo, state: "session-expired" },
            });
            return;
          }
          if (
            result.error.code === "invalid-input" &&
            result.error.fields?.length
          ) {
            const backendErrors: ProfileErrors = {};
            for (const field of result.error.fields) {
              if (field === "phone") continue;
              backendErrors[field] =
                field === "termsAccepted"
                    ? "termsRequired"
                    : "invalidField";
            }
            setErrors(backendErrors);
          setFormError(
            result.error.fields.includes("phone") ? "invalidField" : undefined,
          );
            return;
          }
          setFormError(
            result.error.code === "invalid-input"
              ? "invalidField"
              : result.error.code === "rate-limited"
                ? "rateLimited"
                : "unavailable",
          );
          return;
        }
        await mergeAndContinue();
      } catch {
        setFormError("unavailable");
      } finally {
        inFlight.current = false;
      }
    });
  };

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={handleSubmit}>
      <fieldset disabled={pending} className="contents">
        <InputField
          feedbackMessages={[copy.required, copy.invalidField]}
          id="first-name"
          name="firstName"
          autoComplete="given-name"
          required
          label={copy.firstName}
          placeholder={copy.firstNamePlaceholder}
          value={values.firstName}
          error={errors.firstName}
          onChange={(event) => updateValue("firstName", event.target.value)}
        />
        <InputField
          feedbackMessages={[copy.required, copy.invalidField]}
          id="last-name"
          name="lastName"
          autoComplete="family-name"
          required
          label={copy.lastName}
          placeholder={copy.lastNamePlaceholder}
          value={values.lastName}
          error={errors.lastName}
          onChange={(event) => updateValue("lastName", event.target.value)}
        />
        <div className="mt-1">
          <div className="flex items-start gap-3">
            <Checkbox
              id="accept-terms"
              name="termsAccepted"
              required
              checked={termsAccepted}
              aria-invalid={Boolean(errors.termsAccepted) || undefined}
              aria-describedby={
                errors.termsAccepted ? "accept-terms-error" : undefined
              }
              onCheckedChange={(checked) => {
                setTermsAccepted(checked === true);
                setErrors((current) => ({
                  ...current,
                  termsAccepted: undefined,
                }));
              }}
            />
            <label
              htmlFor="accept-terms"
              className="cursor-pointer type-body-sm text-gray-600"
            >
              {copy.terms}
            </label>
          </div>
          <FieldFeedback
              id="accept-terms-error"
              className="mt-1.5"
             reserve={[copy.termsRequired]}>
              {errors.termsAccepted}
            </FieldFeedback>
        </div>

        <FieldFeedback role="alert" reserve={[copy.invalidField, copy.rateLimited, copy.unavailable]}>
            {formError}
          </FieldFeedback>
        <Button
          type="submit"
          size="lg"
          className="mt-5 w-full"
          loading={pending}
          loadingLabel={copy.submitting}
        >
          {copy.submit}
        </Button>
      </fieldset>
    </form>
  );
}
