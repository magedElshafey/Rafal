"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function AffiliateCodeActions({ code, message }: { code: string; message: string }) {
  const t = useTranslations("AffiliatePanel.code");
  const [feedback, setFeedback] = useState<"codeCopied" | "messageCopied" | "copyFailed">();
  const [pending, setPending] = useState(false);

  async function copy(value: string, success: "codeCopied" | "messageCopied") {
    setFeedback(undefined);
    setPending(true);
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(success);
    } catch {
      setFeedback("copyFailed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={pending} onClick={() => void copy(code, "codeCopied")}>{t("copyCode")}</Button>
        <Button variant="outline" disabled={pending || !message} onClick={() => void copy(message, "messageCopied")}>{t("copyMessage")}</Button>
      </div>
      <p role="status" className="type-body text-gray-700">{feedback ? t(feedback) : null}</p>
    </div>
  );
}
