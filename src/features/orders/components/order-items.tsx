import { useTranslations } from "next-intl";
import type { Locale } from "next-intl";

import { VariantAttributeValue } from "@/components/ui/variant-attribute-value";
import type { OrderDetails } from "@/features/orders/types/order.types";
import { formatOrderMoney } from "@/features/orders/utils/order-formatters";
import {
  OrderProductReviewAction,
  type OrderProductReviewCopy,
} from "@/features/reviews/components/order-product-review-action";
import {
  getVariantAttributeEntries,
  getVariantAttributeLabel,
} from "@/lib/variant-attributes";

type OrderItemsProps = {
  attributeLabels: Readonly<Record<string, string>>;
  currency: string | NonNullable<OrderDetails["money"]["currencyDetails"]>;
  items: OrderDetails["items"];
  returnLines?: OrderDetails["returnLines"];
  locale: Locale;
  quantityLabel: (count: number) => string;
  reviewCopy?: OrderProductReviewCopy;
  title: string;
  unitPriceLabel: string;
};

export function OrderItems({
  attributeLabels,
  currency,
  items,
  returnLines,
  locale,
  quantityLabel,
  reviewCopy,
  title,
  unitPriceLabel,
}: OrderItemsProps) {
  const t = useTranslations("Account.returnTracking");
  return (
    <section className="rounded-lg border border-gray-200 bg-gray-0 p-5 sm:p-7">
      <h2 className="text-h4 font-bold text-gray-1000">{title}</h2>
      <ul className="mt-3 divide-y divide-gray-200">
        {items.map((item) => {
          const attributes = getVariantAttributeEntries(item.variantAttributes);

          return (
            <li
              key={item.orderItemId}
              className="flex min-w-0 flex-col gap-3 py-4 first:pt-2 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <h3 className="type-body font-bold text-gray-1000">
                  {item.productName}
                </h3>
                {item.productId === null && attributes.length === 0 && item.variantSku ? (
                  <p className="mt-1 type-caption text-gray-500"><bdi>{item.variantSku}</bdi></p>
                ) : null}
                {item.qtyReturned != null && item.qtyReturned > 0 && <p className="type-caption">{t("returnedUnits",{count:item.qtyReturned,total:item.quantity})}</p>}
                {returnLines?.find(l => String(l.order_line_id) === item.orderItemId)?.refunded_quantity ? <p className="mt-1 type-caption text-gold-600">{t("returnedLine", { count: returnLines.find(l => String(l.order_line_id) === item.orderItemId)!.refunded_quantity, total: item.quantity })}</p> : null}
                {attributes.length > 0 ? (
                  <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 type-caption text-gray-500">
                    {attributes.map(([name, value]) => (
                      <div key={name} className="flex gap-1">
                        <dt className="font-medium">
                          {getVariantAttributeLabel(name, attributeLabels)}:
                        </dt>
                        <dd className="flex items-center">
                          <VariantAttributeValue
                            attributeKey={name}
                            attributeValue={value}
                          />
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <p className="mt-1.5 type-body-sm text-gray-600">
                  {quantityLabel(item.quantity)}
                </p>
              </div>
              <div className="shrink-0 sm:text-end">
                <p className="type-body font-bold text-gray-1000">
                  <bdi>{formatOrderMoney(locale, item.lineTotal, currency)}</bdi>
                </p>
                <p className="mt-1 type-caption text-gray-500">
                  {unitPriceLabel}: {" "}
                  <bdi>
                    {formatOrderMoney(locale, item.unitPrice, currency)}
                  </bdi>
                </p>
                {reviewCopy && item.productId ? (
                  <div className="mt-3">
                    <OrderProductReviewAction
                      copy={reviewCopy}
                      locale={locale}
                      productId={item.productId}
                      productName={item.productName}
                    />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
