import "server-only";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { Locale } from "next-intl";
import { serverEnv } from "@/config/server-env";
import { serverApi } from "@/lib/api/server-api";

// Explicit local test-launcher opt-in. Never an account session or production proof producer.
export async function returnGuestFixtureHeaders(readOnly = false): Promise<Record<string, string>> {
  if (process.env.NODE_ENV !== "development" || process.env.RAFAL_RETURN_GUEST_FIXTURE !== "1") return {};
  const api = serverEnv.apiBaseUrl, site = serverEnv.siteUrl;
  if (api.protocol !== "http:" || api.hostname !== "127.0.0.1" || site.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(site.hostname)) return {};
  const incoming = await headers();
  const sameOrigin = incoming.get("origin") === site.origin;
  const navigation = readOnly && !incoming.get("origin") && ["same-origin", "none"].includes(incoming.get("sec-fetch-site") ?? "");
  if ((!sameOrigin && !navigation) || incoming.get("host") !== site.host) return {};
  const cookieStore = await cookies();
  // Account and fixture credentials must never be combined.
  if (cookieStore.get("rafal_auth_access_token")?.value) return {};
  const credential = cookieStore.get("rafal_return_fixture")?.value;
  return credential && /^[A-Za-z0-9_-]{43}$/.test(credential) ? { "X-Rafal-Return-Fixture-Session": credential } : {};
}

export async function exchangeReturnGuestFixtureProof(locale: Locale, orderNumber: string, payload: unknown, fixtureHeaders: Record<string, string>, signal?: AbortSignal): Promise<void> {
  const credential = fixtureHeaders["X-Rafal-Return-Fixture-Session"];
  if (!credential || !payload || typeof payload !== "object" || !("data" in payload)) return;
  const data = payload.data;
  if (!data || typeof data !== "object" || !("return_verification_id" in data) || typeof data.return_verification_id !== "string") return;
  // Stable command identity for repeated lookup of the same already-provisioned proof.
  const digest = createHash("sha256").update(`${credential}:${data.return_verification_id}`).digest("hex");
  const key = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
  await serverApi.request({ locale, path: `/orders/${encodeURIComponent(orderNumber)}/return-access-grants`, method: "POST",
    headers: { ...fixtureHeaders, "Idempotency-Key": key }, body: { verification_id: data.return_verification_id }, retry: false, signal });
}
