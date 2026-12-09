import "server-only";

import type { Locale } from "next-intl";

import { parseGuestOrderLookupResponse } from "@/features/orders/api/parse-guest-order-dto";
import type { GuestOrderLookupInput } from "@/features/orders/types/guest-order-lookup.types";
import { buildGuestOrderLookupFormData } from "@/features/orders/utils/guest-order-lookup-contract";
import { serverApi } from "@/lib/api/server-api";

export async function lookupGuestOrderDto(
  locale: Locale,
  input: GuestOrderLookupInput,
  signal?: AbortSignal,
) {
  const fixture = process.env.NODE_ENV === "development" && process.env.RAFAL_RETURN_GUEST_FIXTURE === "1"
    ? await import("@/features/order-returns/server/return-guest-fixture") : null;
  const fixtureHeaders = fixture ? await fixture.returnGuestFixtureHeaders() : {};
  const payload = await serverApi.request<unknown, FormData>({ locale,
    path: "/orders/lookup",
    method: "POST",
    headers: { "Accept-Language": locale, ...fixtureHeaders },
    body: buildGuestOrderLookupFormData(input),
    signal,
  });
  const parsed = parseGuestOrderLookupResponse(payload);
  if (fixture && parsed.data.order_number === input.orderNumber) {
    await fixture.exchangeReturnGuestFixtureProof(locale, input.orderNumber, payload, fixtureHeaders, signal);
  }
  return parsed;
}
