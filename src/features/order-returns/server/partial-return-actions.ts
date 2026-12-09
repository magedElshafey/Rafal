"use server";
import type { Locale } from "next-intl";
import { parseCustomerQuote, parseReturnCommand, unwrapReturn, type CreateReturnInput, type QuoteSelection } from "../api/partial-return-dto";
import { readReturnContext, returnFailure, returnRequest } from "./partial-returns.server";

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
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return { ok: false as const, code: "INVALID_REQUEST", status: 400, fields: [] };
    const data = parseReturnCommand(unwrapReturn(await returnRequest(locale, order, "returns", { method: "POST", headers: { "Idempotency-Key": key }, body })));
    return { ok: true as const, data };
  } catch (error) { return returnFailure(error); }
}
