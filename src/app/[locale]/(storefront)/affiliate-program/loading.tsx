import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Skeleton } from "@/components/ui/skeleton";

export default async function Loading() {
  const t = await getTranslations("AffiliateProgram");
  return <Container className="main-content-spacing space-y-6" role="status"><span className="sr-only">{t("loading")}</span><Skeleton className="h-12 w-2/3" /><Skeleton className="h-64 w-full" /></Container>;
}
