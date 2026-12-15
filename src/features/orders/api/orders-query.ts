import type { OrderCustomerStatus } from "@/features/orders/utils/order-filters";

export function buildOrdersListQuery(
  page: number,
  customerStatuses?: readonly OrderCustomerStatus[],
) {
  if (customerStatuses?.length === 1 && customerStatuses[0] === "returned") return {page, status:"returned"};
  return {
    page,
    ...(customerStatuses?.length
      ? { "status[]": [...customerStatuses] }
      : {}),
  };
}
