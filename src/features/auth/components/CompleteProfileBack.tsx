"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { cancelPendingRegistration } from "@/features/auth/actions/cancel-pending-registration";
import { useRouter } from "@/i18n/navigation";
import { authBackControlClassName } from "./AuthBackLink";

export function CompleteProfileBack({ label, error, returnTo }: { label: string; error: string; returnTo: string }) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function goBack() {
    if (inFlight.current) return;
    inFlight.current = true;
    setFailed(false);
    startTransition(async () => {
      try {
        const result = await cancelPendingRegistration();
        if (!result.ok) { setFailed(true); return; }
        router.replace({ pathname: "/login", query: { returnTo } });
      } catch {
        setFailed(true);
      } finally {
        inFlight.current = false;
      }
    });
  }

  return <>
    <button type="button" aria-label={label} aria-busy={pending || undefined} disabled={pending}
      className={authBackControlClassName} onClick={goBack}>
      <ArrowLeftIcon aria-hidden="true" className="size-4 rtl:rotate-180" />
    </button>
    {failed && <p role="alert" className="mt-2 type-body-sm text-destructive">{error}</p>}
  </>;
}
