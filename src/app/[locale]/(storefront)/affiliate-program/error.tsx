"use client";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations("AffiliateProgram");
  return <Container className="main-content-spacing space-y-6"><h1 className="text-h1 font-bold">{t("title")}</h1><p role="alert">{t("unavailable")}</p><Button onClick={reset}>{t("refresh")}</Button></Container>;
}
