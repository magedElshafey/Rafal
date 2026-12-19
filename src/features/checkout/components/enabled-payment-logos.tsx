import "server-only";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ApplePayIcon, TabbyIcon, TamaraIcon } from "@/components/ui/icons/brand-icons";
import type { CheckoutPaymentMethod } from "@/features/checkout/types/checkout.types";
import { selectEnabledPaymentLogos } from "@/features/checkout/utils/enabled-payment-logos";

export async function EnabledPaymentLogos({ locale, methods = [] }: { locale: Locale; methods?: readonly CheckoutPaymentMethod[] }) {
  const enabled = selectEnabledPaymentLogos(methods);
  if (enabled.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Common.footer" });
  const icons = {
    apple_pay: ApplePayIcon,
    apple: ApplePayIcon,
    tabby: TabbyIcon,
    tamara: TamaraIcon,
  } as const;
  return <ul className="flex flex-wrap items-center gap-2" aria-label={t("bottom.availablePaymentMethods")}>
    {enabled.map((method) => {
      const Icon = icons[method.code as keyof typeof icons] as typeof ApplePayIcon | undefined;
      return <li key={method.code} className="flex items-center gap-1 rounded-md border border-current/20 px-2 py-1 type-caption" aria-label={method.label}>
        {Icon && <Icon aria-hidden="true" className="h-5 w-8" />}
        <span>{method.label}</span>
      </li>;
    })}
  </ul>;
}
