export type AccountNavigationKey =
  | "profile"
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
