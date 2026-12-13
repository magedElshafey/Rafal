"use server";

import type { Locale } from "next-intl";
import { ApiError } from "@/lib/api/api-error";
import { createAffiliatePayout, getAffiliateMeDto, getAffiliatePayouts } from "../api/affiliate-panel-api.server";
import type { AffiliatePayouts } from "../api/parse-affiliate-payouts";
import { getAffiliateNextStepFromError } from "../server/affiliate-boundary";
import { getAffiliateAccessToken } from "../server/affiliate-session";
import {
  normalizePayoutAmount, payoutMinorUnits, validateAffiliatePayout,
  type AffiliatePayoutInput, type PayoutErrors, type PayoutField,
} from "../utils/affiliate-payout-validation";
import { isRecord, parseAffiliateLocale } from "./affiliate-action-utils";

type AccessFailure =
  | { kind: "signIn" }
  | { kind: "onboarding"; nextStep: "change_password" | "accept_terms" }
  | { kind: "restricted" | "accountChanged" | "unavailable" };

type PayoutBlock = "pending" | "negative" | "ineligible";

function blockReason(data: AffiliatePayouts): PayoutBlock | undefined {
  if (data.payouts.some((payout) => payout.status === "pending")) return "pending";
  if (payoutMinorUnits(data.availableBalance, data.currency.decimals) < BigInt(0)) return "negative";
  if (!data.canRequestPayout) return "ineligible";
}

function accessFailure(error: unknown): AccessFailure | undefined {
  if (!(error instanceof ApiError)) return;
  if (error.status === 401) return { kind: "signIn" };
  if (error.status !== 403) return;
  const nextStep = getAffiliateNextStepFromError(error);
  return nextStep ? { kind: "onboarding", nextStep } : { kind: "restricted" };
}

async function readPayoutContext(locale: Locale, expectedAffiliate: unknown) {
  try {
    const token = await getAffiliateAccessToken();
    if (!token) return { failure: { kind: "signIn" } } as const;
    const { data: me } = await getAffiliateMeDto(locale, token);
    if (me.id !== expectedAffiliate) return { failure: { kind: "accountChanged" } } as const;
    if (me.next_step) return { failure: { kind: "onboarding", nextStep: me.next_step } } as const;
    const data = await getAffiliatePayouts(locale, token);
    return { token, data };
  } catch (error) {
    return { failure: accessFailure(error) ?? { kind: "unavailable" } } as const;
  }
}

function parseInput(value: unknown): AffiliatePayoutInput | null {
  if (!isRecord(value)) return null;
  const { amount, beneficiary_name, iban, save_bank_details } = value;
  if (typeof amount !== "string" || typeof beneficiary_name !== "string" ||
    typeof iban !== "string" || typeof save_bank_details !== "boolean") return null;
  return { amount: amount.trim(), beneficiary_name: beneficiary_name.trim(), iban: iban.trim(), save_bank_details };
}

function validationFields(error: ApiError): PayoutErrors {
  const fields: PayoutErrors = {};
  if (isRecord(error.details)) {
    for (const field of ["amount", "beneficiary_name", "iban"] satisfies PayoutField[]) {
      if (Object.hasOwn(error.details, field)) fields[field] = "invalid";
    }
  }
  return fields;
}

export async function requestAffiliatePayout(input: unknown, localeValue: unknown, expectedAffiliate: unknown) {
  const locale = parseAffiliateLocale(localeValue);
  const body = parseInput(input);
  if (!locale || !body) return { kind: "validation", fields: {} } as const;
  const context = await readPayoutContext(locale, expectedAffiliate);
  if (context.failure) return context.failure;

  const blocked = blockReason(context.data);
  if (blocked) return { kind: blocked };
  const { minPayout, availableBalance } = context.data;
  const fields = validateAffiliatePayout(body, minPayout, availableBalance, context.data.currency.decimals);
  if (Object.keys(fields).length) return { kind: "validation", fields } as const;

  try {
    await createAffiliatePayout(locale, context.token, { ...body, amount: normalizePayoutAmount(body.amount, context.data.currency.decimals), iban: body.iban.replace(/\s+/g, "").toUpperCase() });
    return { kind: "created" } as const;
  } catch (error) {
    const failure = accessFailure(error);
    if (failure) return failure;
    if (error instanceof ApiError && error.status === 409) return { kind: "conflict" } as const;
    if (error instanceof ApiError && error.status === 422) {
      // The documented pending-request rejection can arrive as a validation error.
      const latest = await readPayoutContext(locale, expectedAffiliate);
      if (!latest.failure) {
        const reason = blockReason(latest.data);
        if (reason) return { kind: reason };
      }
      return { kind: "validation", fields: validationFields(error) } as const;
    }
    if (error instanceof ApiError && error.status === 429) return { kind: "rateLimited" } as const;
    // A timeout, server error or malformed success can follow a committed request.
    return { kind: "uncertain", knownIds: context.data.payouts.map(({ id }) => id) } as const;
  }
}

export async function reconcileAffiliatePayout(localeValue: unknown, expectedAffiliate: unknown, knownIds: unknown) {
  const locale = parseAffiliateLocale(localeValue);
  if (!locale || !Array.isArray(knownIds)) return { kind: "unavailable" } as const;
  const context = await readPayoutContext(locale, expectedAffiliate);
  if (context.failure) return context.failure;
  const reason = blockReason(context.data);
  if (reason) return { kind: reason };
  const previous = new Set(knownIds);
  return { kind: context.data.payouts.some(({ id }) => !previous.has(id)) ? "historyChanged" : "reviewed" } as const;
}
