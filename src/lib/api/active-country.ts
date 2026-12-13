import type { Locale } from "next-intl";
import { getStoreRoute } from "@/i18n/routing";
import { ApiError } from "./api-error";
import type { createHttpClient } from "./http-client";
import { backendRequest } from "./backend-request";

export async function assertActiveCountry(
  transport: ReturnType<typeof createHttpClient>, locale: Locale,
): Promise<void> {
  const country = getStoreRoute(locale).country;
  if (country === "SA") return;
  const response = await transport.request<{ success: boolean; data: unknown[] }>(
    backendRequest(locale, { path: "/countries", cache: "no-store", retry: false }));
  if (response.success !== true || !Array.isArray(response.data) ||
      !response.data.some(row => !!row && typeof row === "object" &&
        (row as Record<string, unknown>).code === country)) {
    throw new ApiError({ status: 403, code: "store-unavailable", message: "The selected store is unavailable." });
  }
}
