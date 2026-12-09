import type { Ref } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Locale } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  OrderDetailsContent,
  OrderDetailsHeader,
  type OrderDetailsContentCopy,
} from "@/features/orders/components/order-details-content";
import type { OrderDetails } from "@/features/orders/types/order.types";

type GuestOrderResultProps = {
  changeDetailsLabel: string;
  copy: OrderDetailsContentCopy;
  headingRef: Ref<HTMLHeadingElement>;
  locale: Locale;
  onChangeDetails: () => void;
  order: OrderDetails;
  returnEligible?: boolean;
};

export function GuestOrderResult({
  changeDetailsLabel,
  copy,
  headingRef,
  locale,
  onChangeDetails,
  order,
  returnEligible = false,
}: GuestOrderResultProps) {
  const t = useTranslations("Account.partialReturns");
  return (
    <div className="space-y-5">
      <OrderDetailsHeader
        copy={copy}
        headingRef={headingRef}
        locale={locale}
        order={order}
        actions={
          <Button variant="outline" onClick={onChangeDetails}>
            {changeDetailsLabel}
          </Button>
        }
      />
      <OrderDetailsContent copy={copy} locale={locale} order={order} />
      {returnEligible ? <Link className="inline-flex rounded-md border border-gray-1000 px-5 py-3" href={`/orders/${encodeURIComponent(order.orderNumber)}/returns/new`}>{t("requestReturn")}</Link> : null}
    </div>
  );
}
