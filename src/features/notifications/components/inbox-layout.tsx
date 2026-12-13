import type { ReactNode } from "react";

export function InboxHeading({title, actions}: {title: string; actions: ReactNode}) {
  return <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-h2 font-bold">{title}</h1><div className="flex flex-wrap items-center gap-3">{actions}</div>
  </header>;
}

export function InboxRow({icon, title, body, footer, unread}: {
  icon: ReactNode; title: ReactNode; body: ReactNode; footer: ReactNode; unread?: boolean;
}) {
  return <li className={`flex min-h-28 items-start gap-3 border-b border-gray-200 p-4 last:border-0 sm:gap-4 sm:p-5 ${unread ? "bg-gold-50" : "bg-gray-0"}`}>
    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-gray-100">{icon}</span>
    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      <div className="type-body font-bold">{title}</div>
      <div className="mt-1 min-h-6 type-body-sm text-gray-700">{body}</div>
      <div className="mt-1 flex min-h-11 flex-wrap items-center gap-x-3 type-caption text-gray-700">{footer}</div>
    </div>
  </li>;
}

export const rowListClass = "overflow-hidden rounded-lg border border-gray-200";
