import { createRuntimeValidators } from "@/lib/api/runtime-validation";
import type { PaginationMeta } from "@/lib/api/pagination";
import { AffiliatePanelContractError } from "./parse-affiliate-panel-dto";
import { affiliateOrderStatuses, affiliatePeriods, isAffiliateDate } from "../utils/affiliate-panel-filters";
import { parseCurrencyDto, type CurrencyDto } from "@/lib/api/currency-dto";

const v = createRuntimeValidators((path, expected) => new AffiliatePanelContractError(path, expected));

function success(value: unknown) {
  const envelope = v.parseRecord(value, "response");
  if (envelope.success !== true) throw new AffiliatePanelContractError("success", "true");
  return envelope;
}

function integer(value: unknown, path: string, minimum = 0) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) {
    throw new AffiliatePanelContractError(path, `an integer of at least ${minimum}`);
  }
  return value;
}

function money(value: unknown, path: string, currency: CurrencyDto) {
  if (typeof value !== "string" || !new RegExp(`^-?\\d+\\.\\d{${currency.decimals}}$`).test(value)) {
    throw new AffiliatePanelContractError(path, `a monetary string with ${currency.decimals} decimal places`);
  }
  return value;
}

export function parseAffiliateDashboard(value: unknown) {
  const data = v.parseRecord(success(value).data, "data");
  const period = v.parseRecord(data.period, "period");
  const tiles = v.parseRecord(data.tiles, "tiles");
  const balances = v.parseRecord(data.balances, "balances");
  const currency = parseCurrencyDto(data.currency, "currency");
  const key = affiliatePeriods.find((item) => item === period.key);
  if (!key || !isAffiliateDate(period.from) || !isAffiliateDate(period.to) || period.from > period.to) {
    throw new AffiliatePanelContractError("period", "a supported period with valid dates");
  }
  if (data.status !== "active" && data.status !== "suspended") {
    throw new AffiliatePanelContractError("status", "active or suspended");
  }
  return {
    currency,
    countryCode: v.parseNonEmptyString(data.country_code, "country_code"),
    period: { key, from: period.from, to: period.to },
    tiles: {
      ordersCount: integer(tiles.orders_count, "tiles.orders_count"),
      sales: money(tiles.sales, "tiles.sales", currency),
      commission: money(tiles.commission, "tiles.commission", currency),
    },
    balances: {
      pending: money(balances.pending, "balances.pending", currency),
      available: money(balances.available, "balances.available", currency),
      totalPaid: money(balances.total_paid, "balances.total_paid", currency),
    },
    canRequestPayout: v.parseBoolean(data.can_request_payout, "can_request_payout"),
    minPayout: money(data.min_payout, "min_payout", currency),
    status: data.status,
    banner: v.parseNullableString(data.banner, "banner"),
  };
}

export function parseAffiliateCode(value: unknown) {
  const data = v.parseRecord(success(value).data, "data");
  const percent = typeof data.discount_percent === "number" ? String(data.discount_percent) : data.discount_percent;
  if (typeof percent !== "string" || !/^\d+(\.\d+)?$/.test(percent)) {
    throw new AffiliatePanelContractError("discount_percent", "a non-negative decimal");
  }
  return {
    code: v.parseNonEmptyString(data.code, "code"),
    discountPercent: percent,
    message: v.parseString(data.message, "message"),
    active: v.parseBoolean(data.active, "active"),
    inactiveReason: v.parseNullableString(data.inactive_reason, "inactive_reason"),
  };
}

export function parseAffiliateOrders(value: unknown) {
  const envelope = success(value);
  const meta = v.parseRecord(envelope.meta, "meta");
  const pagination: PaginationMeta = {
    current_page: integer(meta.current_page, "meta.current_page", 1),
    last_page: integer(meta.last_page, "meta.last_page", 1),
    per_page: integer(meta.per_page, "meta.per_page", 1),
    total: integer(meta.total, "meta.total"),
  };
  const orders = v.parseArray(envelope.data, "data").map((item, index) => {
    const path = `data[${index}]`;
    const row = v.parseRecord(item, path);
    const currency = parseCurrencyDto(row.currency, `${path}.currency`);
    const status = affiliateOrderStatuses.find((value) => value === row.status);
    if (!status) throw new AffiliatePanelContractError(`${path}.status`, "a commission status");
    const date = v.parseNonEmptyString(row.date, `${path}.date`);
    if (!isAffiliateDate(date.slice(0, 10)) || !Number.isFinite(Date.parse(date))) {
      throw new AffiliatePanelContractError(`${path}.date`, "a valid order date");
    }
    return {
      date,
      orderNumber: v.parseNonEmptyString(row.order_number, `${path}.order_number`),
      currency,
      base: money(row.base, `${path}.base`, currency),
      commission: money(row.commission, `${path}.commission`, currency),
      status,
      statusLabel: v.parseNonEmptyString(row.status_label, `${path}.status_label`),
      adjustment: money(row.adjustment, `${path}.adjustment`, currency),
      adjustmentLabel: v.parseNullableString(row.adjustment_label, `${path}.adjustment_label`),
    };
  });
  return { orders, pagination };
}
