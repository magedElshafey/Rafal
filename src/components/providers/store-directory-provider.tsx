"use client";

import type { Locale } from "next-intl";
import { getStoreRoute } from "@/i18n/routing";
import { createContext, useContext } from "react";
import type { LiveStore } from "@/features/location/api/store-directory";

export const StoreDirectoryContext = createContext<readonly LiveStore[]>([]);

export function useDeliveryDialCode(locale: Locale) {
  const country = getStoreRoute(locale).country;
  return useContext(StoreDirectoryContext).find(store => store.code === country)?.dialCode ?? (country === "SA" ? "+966" : "");
}
