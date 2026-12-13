import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Skeleton } from "@/components/ui/skeleton";
import { InboxHeading, InboxRow, rowListClass } from "@/features/notifications/components/inbox-layout";

export default async function NotificationsLoading() {
  const t = await getTranslations("Common.notificationInbox");
  return <Container size="narrow" className="main-content-spacing pb-12" aria-busy="true" aria-label={t("loading")}>
    <InboxHeading title={t("title")} actions={<Skeleton className="h-11 w-44" />} />
    <ul aria-hidden="true" className={rowListClass}>{[0,1,2].map(key => <InboxRow key={key}
      icon={<Skeleton className="size-5" />} title={<Skeleton className="h-5 w-1/2" />}
      body={<Skeleton className="h-6 w-5/6" />} footer={<Skeleton className="h-4 w-24" />} />)}</ul>
  </Container>;
}
