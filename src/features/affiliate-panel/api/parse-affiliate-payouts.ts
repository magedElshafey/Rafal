import { createRuntimeValidators } from "@/lib/api/runtime-validation";
import { AffiliatePanelContractError } from "./parse-affiliate-panel-dto";
import { isAffiliateDate } from "../utils/affiliate-panel-filters";
import { parseCurrencyDto, type CurrencyDto } from "@/lib/api/currency-dto";

const v = createRuntimeValidators((path, expected) => new AffiliatePanelContractError(path, expected));

function successfulData(payload: unknown) {
  const envelope = v.parseRecord(payload, "response");
  if (envelope.success !== true) throw new AffiliatePanelContractError("response.success", "true");
  return v.parseRecord(envelope.data, "response.data");
}

function money(value: unknown, path: string, currency: CurrencyDto) {
  if (typeof value !== "string" || !new RegExp(`^-?\\d+\\.\\d{${currency.decimals}}$`).test(value)) {
    throw new AffiliatePanelContractError(path, `a monetary string with ${currency.decimals} decimal places`);
  }
  return value;
}

function maskedIban(value: unknown, path: string) {
  const mask = v.parseNonEmptyString(value, path);
  if (!/^(?:[A-Z]{2}\s*)?[*•●Xx\s-]+[A-Z0-9]{4}$/.test(mask) || !/[*•●Xx]/.test(mask)) {
    throw new AffiliatePanelContractError(path, "a masked IBAN ending in four digits");
  }
  return mask;
}

// Allowlisted display fields may contain backend free text. Strip any full IBAN before rendering.
function redactIban(value: string) {
  return value.replace(/\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]){11,30}\b/gi, "••••");
}

function nullableText(value: unknown, path: string) {
  const text = v.parseNullableString(value, path);
  return text === null ? null : redactIban(text);
}

function date(value: unknown, path: string) {
  const timestamp = v.parseNonEmptyString(value, path);
  if (!isAffiliateDate(timestamp.slice(0, 10)) || !Number.isFinite(Date.parse(timestamp))) {
    throw new AffiliatePanelContractError(path, "a valid payout date");
  }
  return timestamp;
}

function payoutId(value: unknown, path: string) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new AffiliatePanelContractError(path, "a positive integer");
  }
  return value;
}

export function parseAffiliatePayouts(payload: unknown) {
  const data = successfulData(payload);
  const currency = parseCurrencyDto(data.currency, "currency");
  const bank = data.bank_details === null ? null : v.parseRecord(data.bank_details, "bank_details");
  return {
    currency,
    countryCode: v.parseNonEmptyString(data.country_code, "country_code"),
    availableBalance: money(data.available_balance, "available_balance", currency),
    minPayout: money(data.min_payout, "min_payout", currency),
    canRequestPayout: v.parseBoolean(data.can_request_payout, "can_request_payout"),
    bankDetails: bank ? {
      beneficiaryName: redactIban(v.parseNonEmptyString(bank.beneficiary_name, "bank_details.beneficiary_name")),
      ibanMasked: maskedIban(bank.iban_masked, "bank_details.iban_masked"),
    } : null,
    payouts: v.parseArray(data.payouts, "payouts").map((value, index) => {
      const path = `payouts[${index}]`;
      const row = v.parseRecord(value, path);
      const payoutCurrency = parseCurrencyDto(row.currency, `${path}.currency`);
      const status = row.status;
      if (status !== "pending" && status !== "paid" && status !== "rejected") {
        throw new AffiliatePanelContractError(`${path}.status`, "a payout status");
      }
      return {
        id: payoutId(row.id, `${path}.id`),
        currency: payoutCurrency,
        amount: money(row.amount, `${path}.amount`, payoutCurrency),
        status,
        statusLabel: redactIban(v.parseNonEmptyString(row.status_label, `${path}.status_label`)),
        beneficiaryName: redactIban(v.parseNonEmptyString(row.beneficiary_name, `${path}.beneficiary_name`)),
        ibanMasked: maskedIban(row.iban_masked, `${path}.iban_masked`),
        transferReference: nullableText(row.transfer_reference, `${path}.transfer_reference`),
        transferredAt: row.transferred_at === null ? null : date(row.transferred_at, `${path}.transferred_at`),
        rejectionReason: nullableText(row.rejection_reason, `${path}.rejection_reason`),
        createdAt: date(row.created_at, `${path}.created_at`),
      };
    }),
  };
}

export type AffiliatePayouts = ReturnType<typeof parseAffiliatePayouts>;

export function confirmCreatedAffiliatePayout(payload: unknown, status: number | undefined) {
  const data = successfulData(payload);
  if (status !== 201 || data.status !== "pending") {
    throw new AffiliatePanelContractError("response", "HTTP 201 with a pending payout");
  }
  payoutId(data.id, "response.data.id");
}
