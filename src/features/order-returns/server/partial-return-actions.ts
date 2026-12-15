"use server";
import type { Locale } from "next-intl";
import {
  estimateMatches,
  type Estimate,
  type Selection,
} from "../api/laravel-returns";
import {
  customerRequest,
  failureStatus,
  readReturnContext,
  readReturnHistory,
  returnsPath,
} from "./partial-returns.server";

export async function quoteCustomerReturn(
  locale: Locale,
  order: string,
  selection: Selection[],
) {
  try {
    const lines = selection.map(({ order_item_id, quantity }) => ({
      order_item_id,
      quantity,
    }));
    const result = await customerRequest<{ success: boolean; data: Estimate }>(
      locale,
      returnsPath(order) + "/estimate",
      { method: "POST", body: { lines } },
    );
    if (!result.success || !estimateMatches(result.data, lines))
      throw new Error("Invalid estimate");
    return { ok: true as const, data: result.data };
  } catch (error) {
    return { ok: false as const, status: failureStatus(error) };
  }
}
export async function loadCustomerHistory(locale: Locale, order: string) {
  try {
    return { ok: true as const, data: await readReturnHistory(locale, order) };
  } catch (error) {
    return { ok: false as const, status: failureStatus(error) };
  }
}
export async function loadReturnContext(locale: Locale, order: string) {
  try {
    return { ok: true as const, data: await readReturnContext(locale, order) };
  } catch (error) {
    return { ok: false as const, status: failureStatus(error) };
  }
}
export async function cancelCustomerReturn(
  locale: Locale,
  order: string,
  reference: string,
) {
  try {
    if (
      !reference ||
      reference.includes("/") ||
      reference === "." ||
      reference === ".."
    )
      return { ok: false, status: 400 };
    const result = await customerRequest<{ success: boolean } | undefined>(
      locale,
      returnsPath(order) + "/" + encodeURIComponent(reference) + "/cancel",
      { method: "POST" },
    );
    return { ok: result == null || result.success === true, status: 200 };
  } catch (error) {
    return { ok: false, status: failureStatus(error) };
  }
}
