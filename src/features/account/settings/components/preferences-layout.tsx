import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { preferenceKeys } from "@/features/notifications/api/parse-notifications";

export function PreferencesCard({heading, loadingLabel, children}: {
  heading: ReactNode; loadingLabel?: string; children: ReactNode;
}) {
  return <section aria-labelledby={loadingLabel ? undefined : "account-notifications-title"} aria-label={loadingLabel}
    aria-busy={loadingLabel ? true : undefined} className="rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-8">
    <h2 id="account-notifications-title" className="text-h3 font-bold">{heading}</h2>{children}
  </section>;
}

export function PreferenceRow({children, control}: {children: ReactNode; control: ReactNode}) {
  return <div className="flex min-h-20 items-center justify-between gap-4 border-b border-gray-200 py-4">
    <div className="min-w-0 flex-1">{children}</div>{control}
  </div>;
}

export function PreferencesSkeleton({label}: {label: string}) {
  return <PreferencesCard loadingLabel={label} heading={<Skeleton className="h-6 w-40 max-w-full" />}>
    {preferenceKeys.map(key => <PreferenceRow key={key} control={<Skeleton className="h-6 w-11 shrink-0 rounded-full" />}>
      <Skeleton className="h-5 w-32 max-w-full" /><Skeleton className="mt-1 h-4 w-5/6" />
    </PreferenceRow>)}
    <Skeleton className="mt-4 h-11 w-36 rounded-md" />
  </PreferencesCard>;
}
