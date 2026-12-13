import type { PaginationMeta } from "@/lib/api/pagination";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalid(): never {
  throw new Error("Invalid notification response");
}

function envelope(value: unknown) {
  if (!record(value) || value.success !== true) return invalid();
  return value;
}

export function isNotificationId(id: unknown): id is string {
  return typeof id === "string" && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
}

function integer(value: unknown, minimum: number) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) return invalid();
  return value;
}

function parseRow(value: unknown) {
  if (!record(value) || !isNotificationId(value.id) || typeof value.type !== "string" ||
      typeof value.title !== "string" || typeof value.body !== "string" || typeof value.is_read !== "boolean") return invalid();
  const nested = record(value.data) ? value.data : {};
  return {
    id: value.id, type: value.type, title: value.title, body: value.body, isRead: value.is_read,
    orderNumber: typeof value.order_number === "string" ? value.order_number : null,
    returnReference: typeof value.return_reference === "string" ? value.return_reference : null,
    returnId: typeof nested.return_id === "number" && Number.isSafeInteger(nested.return_id) &&
      nested.return_id > 0 && (nested.order_number === undefined || nested.order_number === value.order_number) &&
      (nested.return_reference === undefined || nested.return_reference === value.return_reference) ? nested.return_id : null,
    readAt: typeof value.read_at === "string" ? value.read_at : null,
    createdAt: typeof value.created_at === "string" && Number.isFinite(Date.parse(value.created_at)) ? value.created_at : null,
  };
}

export function parseNotifications(value: unknown) {
  const { data, meta } = envelope(value);
  if (!Array.isArray(data) || !record(meta)) return invalid();
  const pagination: PaginationMeta = {
    current_page: integer(meta.current_page, 1), last_page: integer(meta.last_page, 1),
    per_page: integer(meta.per_page, 1), total: integer(meta.total, 0),
  };
  const items = data.map(parseRow);
  if ((pagination.total === 0 && pagination.last_page !== 1) || items.length > pagination.per_page || items.length > pagination.total ||
      new Set(items.map(item => item.id)).size !== items.length ||
      (!items.length && pagination.total > 0 && pagination.current_page <= pagination.last_page)) return invalid();
  return { items, pagination };
}

export type NotificationPage = ReturnType<typeof parseNotifications>;
export type NotificationRow = ReturnType<typeof parseRow>;

export function parseUnreadCount(value: unknown) {
  const { data } = envelope(value);
  return record(data) ? integer(data.unread_count, 0) : invalid();
}

export const preferenceKeys = ["order_status", "promotional_offer", "account_security", "wishlist_low_stock"] as const;
export type Preferences = Record<typeof preferenceKeys[number], boolean>;
export function preferenceValues(value: unknown): Preferences {
  if (!record(value)) return invalid();
  const {order_status, promotional_offer, account_security, wishlist_low_stock} = value;
  if (typeof order_status !== "boolean" || typeof promotional_offer !== "boolean" ||
      typeof account_security !== "boolean" || typeof wishlist_low_stock !== "boolean") return invalid();
  return {order_status, promotional_offer, account_security, wishlist_low_stock};
}

export function parsePreferences(value: unknown) {
  const { data } = envelope(value);
  if (!record(data)) return invalid();
  if (!("preferences" in data)) return preferenceValues(data);
  const nested = preferenceValues(data.preferences);
  if (preferenceKeys.some(key => key in data)) {
    const direct = preferenceValues(data);
    if (preferenceKeys.some(key => direct[key] !== nested[key])) return invalid();
  }
  return nested;
}

export function checkMutation(value: unknown) {
  envelope(value);
}
