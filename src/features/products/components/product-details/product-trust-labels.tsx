import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { EnabledPaymentLogos } from "@/features/checkout/components/enabled-payment-logos";
import type { PublicSettings } from "@/features/settings/types/public-settings.types";
import type { Locale } from "next-intl";

type Copy = { guarantee: string; returns: string; returnPolicy: string; engravedRestriction: string; giftWrap: string };

export function ProductTrustLabels({ settings, locale, copy }: { settings: PublicSettings; locale: Locale; copy: Copy }) {
  const labels: ReactNode[] = [<li key="guarantee">{copy.guarantee}</li>];
  if (settings.returnWindowDays) labels.push(<li key="returns">
    <Link href="/returns" className="underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={`${copy.returns.replace("{days}", new Intl.NumberFormat(locale).format(settings.returnWindowDays))}. ${copy.returnPolicy}`}>
      {copy.returns.replace("{days}", new Intl.NumberFormat(locale).format(settings.returnWindowDays))}
    </Link>
  </li>);
  if (settings.giftWrapEnabled) labels.push(<li key="gift">{copy.giftWrap}</li>);
  return <div className="space-y-3 border-t border-gray-200 pt-4 type-body-sm text-gray-700">
    <ul className="flex flex-wrap gap-x-5 gap-y-2">{labels}</ul>
    {settings.returnWindowDays && <p className="type-caption text-gray-600">{copy.engravedRestriction}</p>}
    <EnabledPaymentLogos locale={locale} />
  </div>;
}
