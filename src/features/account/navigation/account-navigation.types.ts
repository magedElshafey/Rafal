export type AccountNavigationKey =
  | "profile"
  | "returns"
  | "orders"
  | "addresses"
  | "wishlist"
  | "loyalty"
  | "settings";

export type AccountNavigationCopy = {
  label: string;
  summaryFallback: string;
  logout: string;
  unavailable: string;
  items: Record<AccountNavigationKey, string>;
};
