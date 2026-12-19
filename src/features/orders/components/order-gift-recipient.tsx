import { useTranslations, type Locale } from "next-intl";

import type { OrderDetails } from "@/features/orders/types/order.types";
import { formatStoreMobileForDisplay } from "@/lib/phone/store-mobile";

type OrderGiftRecipientProps = {
  gift: NonNullable<OrderDetails["gift"]>;
  locale: Locale;
};

export function OrderGiftRecipient({
  gift,
  locale,
}: OrderGiftRecipientProps) {
  const labels = useTranslations("Account.orders.details.gift");
  const separator = locale.startsWith("ar") ? "، " : ", ";
  const recipient = gift.recipient;

  return (
    <section className="rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-7">
      <h2 className="text-h4 font-bold text-gray-1000">{labels("title")}</h2>
      <dl className="mt-4 grid gap-4 type-body sm:grid-cols-2">
        {recipient ? <div>
          <dt className="text-gray-500">{labels("address")}</dt>
          <dd className="mt-1 text-gray-700">
            <span className="font-medium">{recipient.name}</span>
            {recipient.name ? " — " : null}
            {[recipient.city?.name, recipient.district, recipient.streetDetails].filter(Boolean).join(separator)}
          </dd>
        </div> : null}
        {recipient?.phone ? (
          <div>
            <dt className="text-gray-500">{labels("phone")}</dt>
            <dd className="mt-1 font-medium text-gray-700">
              <bdi dir="ltr">
                {formatStoreMobileForDisplay(recipient.phone)}
              </bdi>
            </dd>
          </div>
        ) : null}
        {gift.isAnonymous || gift.senderName ? <div><dt className="text-gray-500">{labels("sender")}</dt><dd className="mt-1 text-gray-700">{gift.isAnonymous ? labels("anonymous") : gift.senderName}</dd></div> : null}
        {gift.giftMessage ? (
          <div className="sm:col-span-2">
            <dt className="text-gray-500">{labels("message")}</dt>
            <dd className="mt-1 text-gray-700">{gift.giftMessage}</dd>
          </div>
        ) : null}
        {gift.hidePrice === true ? <div><dt className="text-gray-500">{labels("hidePrice")}</dt></div> : null}
        {gift.giftWrap === true ? <div><dt className="text-gray-500">{labels("giftWrap")}</dt></div> : null}
      </dl>
    </section>
  );
}
