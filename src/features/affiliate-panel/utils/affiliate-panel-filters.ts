export const affiliatePeriods = ["this_month", "last_7_days", "last_30_days", "custom"] as const;
export const affiliateOrderStatuses = ["pending", "approved", "cancelled"] as const;

export type AffiliatePeriod = typeof affiliatePeriods[number];
export type AffiliateOrderStatus = typeof affiliateOrderStatuses[number];
export type AffiliateQuery = Record<string, string | string[] | undefined>;
export type DashboardFilter =
  | { period: Exclude<AffiliatePeriod, "custom"> }
  | { period: "custom"; from: string; to: string };
export type OrdersFilter = { page: number; status?: AffiliateOrderStatus };

export function isAffiliateDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseDashboardFilter({ period, from, to }: AffiliateQuery): DashboardFilter | null {
  if (period === "custom") {
    return isAffiliateDate(from) && isAffiliateDate(to) && from <= to ? { period, from, to } : null;
  }
  if (period === undefined) return { period: "this_month" };
  return period === "this_month" || period === "last_7_days" || period === "last_30_days" ? { period } : null;
}

export function parseOrdersFilter({ page, status }: AffiliateQuery): OrdersFilter {
  const number = typeof page === "string" && /^[1-9]\d*$/.test(page) ? Number(page) : 1;
  return {
    page: Number.isSafeInteger(number) ? number : 1,
    status: affiliateOrderStatuses.find((value) => value === status),
  };
}
