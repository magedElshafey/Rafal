import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

// A shell query can finish before a streamed PDP hydrates. During that first
// render use the server's cart snapshot, then observe the live query cache.
export function useCartHydrated() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
