"use server";
import type { Locale } from "next-intl";
import { parseCustomerQuote, parseReturnCommand, unwrapReturn, type CreateReturnInput, type QuoteSelection } from "../api/partial-return-dto";
import { readReturnContext, readReturnHistory, returnFailure, returnRequest } from "./partial-returns.server";

export async function loadReturnContext(locale: Locale, order: string) {
  try { return { ok: true as const, data: await readReturnContext(locale, order) }; } catch (error) { return returnFailure(error); }
}
export async function quoteCustomerReturn(locale: Locale, order: string, expected_order_version: number, lines: QuoteSelection[]) {
  try {
    const data = parseCustomerQuote(unwrapReturn(await returnRequest(locale, order, "returns/quote", { method: "POST", body: { expected_order_version, lines } })));
    return { ok: true as const, data };
  } catch (error) { return returnFailure(error); }
}
export async function submitCustomerReturn(locale: Locale, order: string, key: string, body: CreateReturnInput) {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return { ok: false as const, code: "INVALID_REQUEST", status: 400, fields: [], lineIds: [] };
    const data = parseReturnCommand(unwrapReturn(await returnRequest(locale, order, "returns", { method: "POST", headers: { "Idempotency-Key": key }, body })));
    return { ok: true as const, data };
  } catch (error) { return returnFailure(error); }
}

export async function loadCustomerHistory(locale: Locale, order: string, page = 1, focusId?: number) {
  try { return { ok: true as const, data: await readReturnHistory(locale, order, page, focusId) }; } catch (error) { return returnFailure(error); }
}
export async function cancelCustomerReturn(locale: Locale, order: string, id: number, key: string, body: { expected_order_version: number; expected_return_version: number }) {
  try {
    if (!Number.isSafeInteger(id) || id < 1 || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key) || !Number.isSafeInteger(body.expected_order_version) || !Number.isSafeInteger(body.expected_return_version)) throw new Error("Invalid cancellation");
    const data = parseReturnCommand(unwrapReturn(await returnRequest(locale, order, `returns/${id}/cancel`, { method: "POST", headers: { "Idempotency-Key": key }, body: { expected_order_version: body.expected_order_version, expected_return_version: body.expected_return_version } })));
    if (data.return_id !== id) throw new Error("Invalid cancellation result");
    return { ok: true as const, data };
  } catch (error) { return returnFailure(error); }
}
