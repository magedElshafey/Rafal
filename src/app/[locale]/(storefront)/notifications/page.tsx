import { getLocale } from "next-intl/server";
import { requireUser } from "@/features/auth/server/auth-boundary";
import { Container } from "@/components/ui/container";
import { readPage } from "@/features/notifications/actions/notification-actions";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { redirect } from "@/i18n/navigation";

export const metadata = {robots: {index: false, follow: false}};

export default async function NotificationsPage({searchParams}: {searchParams: Promise<{page?: string | string[]}>}) {
  const locale = await getLocale();
  const raw = (await searchParams).page;
  const parsed = typeof raw === "string" && /^[1-9]\d*$/.test(raw) ? Number(raw) : 1;
  const page = Number.isSafeInteger(parsed) ? parsed : 1;
  const returnTo = page === 1 ? "/notifications" : `/notifications?page=${page}`;
  const user = await requireUser(returnTo, locale);
  const scope = {locale, customer: user.id};
  const initial = await readPage(scope, page);
  if (!initial.ok && initial.reason === "expired") return redirect({href: {pathname: "/login", query: {returnTo, state: "session-expired"}}, locale});
  return <Container size="narrow" className="main-content-spacing pb-12"><NotificationList key={`${user.id}:${locale}:${page}`}
    scope={scope} page={page} initial={initial.ok ? initial.value : null} /></Container>;
}
