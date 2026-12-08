import "server-only";

import type { Locale } from "next-intl";

import {
  parseOrderDetailsResponse,
  parseOrdersPageResponse,
} from "@/features/orders/api/parse-orders-dto";
import { buildOrdersListQuery } from "@/features/orders/api/orders-query";
import type { OrderCustomerStatus } from "@/features/orders/utils/order-filters";
import { serverApi } from "@/lib/api/server-api";

export async function getOrdersPageDto(
  locale: Locale,
  accessToken: string,
  page: number,
  customerStatuses?: readonly OrderCustomerStatus[],
  country?: string,
) {
  const payload = await serverApi.request<unknown>({ locale,
    path: "/orders",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": locale,
    },
    query: { ...buildOrdersListQuery(page, customerStatuses), ...(country ? { country_code: country } : {}) },
  });

  return parseOrdersPageResponse(payload);
}

export async function getOrderCountriesDto(locale: Locale, accessToken: string) {
  const response = await serverApi.request<{ success: boolean; data: unknown[] }>({ locale, path: "/orders/countries", headers: { Authorization: `Bearer ${accessToken}` } });
  if (response.success !== true || !Array.isArray(response.data)) throw new Error("Invalid order countries.");
  return response.data.map(value => {
    if (!value || typeof value !== "object") throw new Error("Invalid order country.");
    const row = value as Record<string, unknown>;
    if (typeof row.code !== "string" || !/^[A-Z]{2}$/.test(row.code) || typeof row.name !== "string" || typeof row.count !== "number" || !Number.isSafeInteger(row.count) || row.count < 1) throw new Error("Invalid order country.");
    return { code: row.code, name: row.name, count: row.count };
  });
}

export async function getOrderDetailsDto(
  locale: Locale,
  accessToken: string,
  orderNumber: string,
) {
  const payload = await serverApi.request<unknown>({ locale,
    path: `/orders/${encodeURIComponent(orderNumber)}`,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": locale,
    },
  });

  return parseOrderDetailsResponse(payload);
}

export async function cancelOrderDto(
  locale: Locale,
  accessToken: string,
  orderNumber: string,
  signal?: AbortSignal,
) {
  const payload = await serverApi.request<unknown>({ locale,
    path: `/orders/${encodeURIComponent(orderNumber)}/cancel`,
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": locale,
    },
    signal,
  });

  return parseOrderDetailsResponse(payload);
}
