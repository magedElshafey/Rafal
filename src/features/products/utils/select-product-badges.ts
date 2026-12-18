const productBadgeKeys = ["out_of_stock", "discount", "free_shipping", "limited_offer", "best_seller", "new", "personalizable"] as const;
export type ProductBadgeKey = (typeof productBadgeKeys)[number];

export function selectProductBadges(keys: readonly string[] | undefined, labels: readonly string[] | undefined) {
  return keys?.flatMap((key, index) => productBadgeKeys.includes(key as ProductBadgeKey)
    ? [{ key: key as ProductBadgeKey, label: labels?.[index] }]
    : []).slice(0, 2) ?? null;
}
