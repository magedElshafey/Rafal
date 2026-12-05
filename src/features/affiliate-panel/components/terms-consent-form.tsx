"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { Locale } from "next-intl";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldFeedback } from "@/components/ui/field";
import { acceptAffiliateTerms } from "@/features/affiliate-panel/actions/accept-affiliate-terms";
import { affiliateStepPath } from "@/features/affiliate-panel/utils/affiliate-next-step";
import { useRouter } from "@/i18n/navigation";

type TermsCopy = {
  consent: string;
  required: string;
  submit: string;
  submitting: string;
  unavailable: string;
};

export function TermsConsentForm({ copy, locale }: { copy: TermsCopy; locale: Locale }) {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accepted) {
      setError(copy.required);
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await acceptAffiliateTerms({ accepted }, locale);
        if (!result.ok) {
          if (result.error.code === "unauthorized") {
            router.replace({ pathname: "/affiliate/login", query: { state: "session-expired" } });
            return;
          }
          setError(result.error.message ?? (result.error.code === "terms-required" ? copy.required : copy.unavailable));
          return;
        }
        router.replace(affiliateStepPath(result.nextStep));
      } catch {
        setError(copy.unavailable);
      }
    });
  }

  return (
    <form className="mt-6" noValidate onSubmit={submit}>
      <fieldset disabled={pending}>
        <div className="flex items-start gap-3">
          <Checkbox
            id="affiliate-accept-terms"
            name="accepted"
            checked={accepted}
            required
            aria-invalid={Boolean(error) || undefined}
            aria-describedby="affiliate-terms-feedback"
            onCheckedChange={(checked) => {
              setAccepted(checked === true);
              setError(undefined);
            }}
          />
          <label className="cursor-pointer type-body text-gray-700" htmlFor="affiliate-accept-terms">
            {copy.consent}
          </label>
        </div>
        <FieldFeedback id="affiliate-terms-feedback" className="mt-2" role="alert" reserve={[copy.required, copy.unavailable]}>
          {error}
        </FieldFeedback>
        <Button className="mt-5 w-full" size="lg" type="submit" loading={pending} loadingLabel={copy.submitting}>
          {copy.submit}
        </Button>
      </fieldset>
    </form>
  );
}
