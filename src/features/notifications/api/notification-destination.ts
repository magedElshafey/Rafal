import type { NotificationRow } from "./parse-notifications";

const orders = new Set(["order.confirmed", "order.processing", "order.shipped", "order.delivered", "order.gift_delivered", "order.cancelled"]);
const returns = new Set(["return.submitted", "return.approved", "return.rejected"]);

export function notificationDestination(row: NotificationRow) {
  const kind = orders.has(row.type) ? "order" : (returns.has(row.type) || (row.type.startsWith("return.") && row.returnId && row.returnReference && row.orderNumber && row.returnReference.startsWith(row.orderNumber + "-R"))) ? "return" : row.type === "wishlist.low_stock" ? "wishlist" : "generic";
  if ((kind !== "order" && kind !== "return") || !row.orderNumber || !/^RF-[A-Za-z0-9-]+$/.test(row.orderNumber)) return {kind, href: null};
  const order = `/account/orders/${encodeURIComponent(row.orderNumber)}`;
  return {kind, href: kind === "return" && row.returnId ? `${order}?return_id=${row.returnId}#return-${row.returnId}` : order};
}
