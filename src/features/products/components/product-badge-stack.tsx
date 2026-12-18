import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { ProductCardBadge } from "@/features/products/components/product-card/product-card";
import { selectProductBadges } from "@/features/products/utils/select-product-badges";
import { cn } from "@/lib/utils";

const variantByKey = {
  out_of_stock: "unavailable",
  discount: "discount",
  free_shipping: "freeShipping",
  limited_offer: "limitedOffer",
  best_seller: "bestSeller",
  new: "new",
  personalizable: "personalization",
} as const;

export function ProductBadgeStack({ badgeKeys, labels, legacyBadge, unavailableLabel, className }: {
  badgeKeys?: readonly string[];
  labels?: readonly string[];
  legacyBadge?: ProductCardBadge;
  unavailableLabel?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("Common.productListing.badges");
  const selected = selectProductBadges(badgeKeys, labels);
  const keyedBadges = selected?.map(({ key, label }, index) => ({
    key: `${index}-${key}`,
    variant: variantByKey[key],
    label: label || t(key),
  }));
  const badges = keyedBadges?.length ? keyedBadges : unavailableLabel
    ? [{ key: "unavailable", variant: "unavailable" as const, label: unavailableLabel }]
    : selected === null && legacyBadge ? [{ key: "legacy", ...legacyBadge }] : [];
  if (badges.length === 0) return null;
  return <div className={cn("pointer-events-none flex max-w-[calc(100%-1rem)] flex-col items-start gap-1", className)}>
    {badges.map(badge => <Badge key={badge.key} variant={badge.variant} className="min-h-5 max-w-full px-[9px] py-1 type-badge leading-none whitespace-normal">{badge.label}</Badge>)}
  </div>;
}
