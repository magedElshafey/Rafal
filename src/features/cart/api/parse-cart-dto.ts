import type {
  CartCouponDto,
  CartDataDto,
  CartGiftRecipientDto,
  CartLineDto,
  CartResponseDto,
  CartTotalsLineDto,
} from "@/features/cart/api/cart-dto";
import {
  parseVariantAttributes,
  VariantAttributesContractError,
} from "@/lib/variant-attributes";
import { parseCurrencyDto } from "@/lib/api/currency-dto";

export class CartContractError extends Error {
  constructor(path: string, expected: string) {
    super(`Invalid Cart API payload at "${path}": expected ${expected}.`);
    this.name = "CartContractError";
  }
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new CartContractError(path, "an object");
  }
  return value as Record<string, unknown>;
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") throw new CartContractError(path, "a string");
  return value;
}

function optionalString(value: unknown, path: string): string | undefined {
  return value === undefined ? undefined : string(value, path);
}

function nullableString(value: unknown, path: string): string | null {
  return value === null ? null : string(value, path);
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new CartContractError(path, "a boolean");
  return value;
}

function positiveInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new CartContractError(path, "a positive integer");
  }
  return value;
}

function nonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new CartContractError(path, "a non-negative integer");
  }
  return value;
}

function decimalString(value: unknown, path: string): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      throw new CartContractError(
        path,
        "a finite non-negative number or decimal string",
      );
    }
    return String(value);
  }

  if (typeof value !== "string") {
    throw new CartContractError(
      path,
      "a finite non-negative number or decimal string",
    );
  }

  const normalized = value.trim();
  if (
    normalized === "" ||
    !/^\d+(?:\.\d+)?$/.test(normalized) ||
    !Number.isFinite(Number(normalized))
  ) {
    throw new CartContractError(
      path,
      "a finite non-negative number or decimal string",
    );
  }
  return normalized;
}

function normalizedDecimal(value: string): string {
  const [integer, fraction = ""] = value.split(".");
  const normalizedInteger = integer.replace(/^0+(?=\d)/, "");
  const normalizedFraction = fraction.replace(/0+$/, "");
  return normalizedFraction
    ? `${normalizedInteger}.${normalizedFraction}`
    : normalizedInteger;
}

function vatIncludedAmount(
  value: Record<string, unknown>,
  path: string,
): string {
  const hasAmount = Object.hasOwn(value, "amount");
  const hasIncludedAmount = Object.hasOwn(value, "included_amount");

  if (!hasAmount && !hasIncludedAmount) {
    throw new CartContractError(
      path,
      'an object containing "amount" or "included_amount"',
    );
  }

  const amount = hasAmount
    ? decimalString(value.amount, `${path}.amount`)
    : undefined;
  const includedAmount = hasIncludedAmount
    ? decimalString(value.included_amount, `${path}.included_amount`)
    : undefined;

  if (
    amount !== undefined &&
    includedAmount !== undefined &&
    normalizedDecimal(amount) !== normalizedDecimal(includedAmount)
  ) {
    throw new CartContractError(
      path,
      'matching "amount" and "included_amount" values',
    );
  }

  return includedAmount ?? amount!;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new CartContractError(path, "an array");
  return value;
}

function cartVariantAttributes(value: unknown, path: string) {
  try {
    return parseVariantAttributes(value, path);
  } catch (error) {
    if (!(error instanceof VariantAttributesContractError)) throw error;
    console.error("[cart:variant-contract] omitted malformed attributes", {
      path,
      reason: error.message,
    });
    return parseVariantAttributes(undefined, path);
  }
}

function parseLine(value: unknown, path: string): CartLineDto {
  const source = record(value, path);
  const stock = record(source.stock, `${path}.stock`);
  const availability =
    source.availability === undefined
      ? undefined
      : record(source.availability, `${path}.availability`);
  const status = string(stock.status, `${path}.stock.status`);
  if (status !== "ok" && status !== "low" && status !== "out_of_stock") {
    throw new CartContractError(`${path}.stock.status`, "a supported stock status");
  }
  const product = record(source.product, `${path}.product`);
  const variant = record(source.variant, `${path}.variant`);

  return {
    id: positiveInteger(source.id, `${path}.id`),
    quantity: positiveInteger(source.quantity, `${path}.quantity`),
    personalization: source.personalization ?? null,
    stock: {
      status,
      available: nonNegativeInteger(stock.available, `${path}.stock.available`),
    },
    ...(availability
      ? {
          availability: {
            city_id: positiveInteger(
              availability.city_id,
              `${path}.availability.city_id`,
            ),
            available: nonNegativeInteger(
              availability.available,
              `${path}.availability.available`,
            ),
            in_stock: boolean(
              availability.in_stock,
              `${path}.availability.in_stock`,
            ),
          },
        }
      : {}),
    product: {
      ...(product.max_order_quantity != null && {
        max_order_quantity: nonNegativeInteger(product.max_order_quantity, `${path}.product.max_order_quantity`),
      }),
      ...(product.max_cart_item_quantity != null && {
        max_cart_item_quantity: nonNegativeInteger(product.max_cart_item_quantity, `${path}.product.max_cart_item_quantity`),
      }),
      id: positiveInteger(product.id, `${path}.product.id`),
      name: string(product.name, `${path}.product.name`),
      slug: string(product.slug, `${path}.product.slug`),
      image: nullableString(product.image, `${path}.product.image`),
      personalizable: boolean(product.personalizable, `${path}.product.personalizable`),
    },
    variant: {
      id: positiveInteger(variant.id, `${path}.variant.id`),
      sku: string(variant.sku, `${path}.variant.sku`),
      attributes: cartVariantAttributes(
        variant.attributes,
        `${path}.variant.attributes`,
      ),
    },
    unit_regular_price: decimalString(source.unit_regular_price, `${path}.unit_regular_price`),
    unit_price: decimalString(source.unit_price, `${path}.unit_price`),
    discount_active: boolean(source.discount_active, `${path}.discount_active`),
    personalization_fee: decimalString(source.personalization_fee, `${path}.personalization_fee`),
    line_total: decimalString(source.line_total, `${path}.line_total`),
  };
}

function parseTotalsLine(value: unknown, path: string): CartTotalsLineDto {
  const source = record(value, path);
  return {
    unit_regular_price: decimalString(source.unit_regular_price, `${path}.unit_regular_price`),
    unit_price: decimalString(source.unit_price, `${path}.unit_price`),
    discount_per_unit: decimalString(source.discount_per_unit, `${path}.discount_per_unit`),
    quantity: positiveInteger(source.quantity, `${path}.quantity`),
    line_subtotal: decimalString(source.line_subtotal, `${path}.line_subtotal`),
    personalization_fee: decimalString(source.personalization_fee, `${path}.personalization_fee`),
    line_total: decimalString(source.line_total, `${path}.line_total`),
    discount_active: boolean(source.discount_active, `${path}.discount_active`),
  };
}

function parseGiftRecipient(
  value: unknown,
  path: string,
): CartGiftRecipientDto {
  const source = record(value, path);
  const city = record(source.city, `${path}.city`);

  return {
    name: string(source.name, `${path}.name`),
    phone: string(source.phone, `${path}.phone`),
    city: {
      id: positiveInteger(city.id, `${path}.city.id`),
      name: string(city.name, `${path}.city.name`),
    },
    district: string(source.district, `${path}.district`),
    street_details: string(
      source.street_details,
      `${path}.street_details`,
    ),
  };
}

function parseCoupon(value: unknown, path: string): CartCouponDto | null {
  if (value === null) return null;
  const source = record(value, path);
  const code = string(source.code, `${path}.code`);
  const applied = boolean(source.applied, `${path}.applied`);
  if (!applied) return { code, applied: false, reason: string(source.reason, `${path}.reason`) };
  const type = source.type;
  if (type !== undefined && type !== "fixed" && type !== "percent" && type !== "affiliate") {
    throw new CartContractError(`${path}.type`, '"fixed", "percent", "affiliate", or an omitted type');
  }
  const common = {
    code,
    applied: true as const,
    discount: decimalString(source.discount, `${path}.discount`),
  };
  if (type === "affiliate") {
    return {
      ...common,
      type,
      ...(source.name === undefined ? {} : { name: string(source.name, `${path}.name`) }),
      percent: decimalString(source.percent, `${path}.percent`),
    };
  }
  return {
    ...common,
    ...(type === undefined ? {} : { type }),
    name: string(source.name, `${path}.name`),
  };
}

function parseData(value: unknown, path: string): CartDataDto {
  const source = record(value, path);
  const city = source.city === undefined ? undefined : record(source.city, `${path}.city`);
  const totals = record(source.totals, `${path}.totals`);
  const freeShipping = record(totals.free_shipping, `${path}.totals.free_shipping`);
  const vat = record(totals.vat, `${path}.totals.vat`);
  const gift = record(source.gift, `${path}.gift`);
  const firstOrderDiscount = totals.first_order_discount == null ? null : record(totals.first_order_discount, `${path}.totals.first_order_discount`);

  return {
    country_code: string(source.country_code, `${path}.country_code`),
    currency: parseCurrencyDto(source.currency, `${path}.currency`),
    token: optionalString(source.token, `${path}.token`),
    city: city
      ? { id: positiveInteger(city.id, `${path}.city.id`), name: string(city.name, `${path}.city.name`) }
      : undefined,
    items_count: nonNegativeInteger(source.items_count, `${path}.items_count`),
    lines_count: nonNegativeInteger(source.lines_count, `${path}.lines_count`),
    items: array(source.items, `${path}.items`).map((item, index) => parseLine(item, `${path}.items[${index}]`)),
    totals: {
      lines: array(totals.lines, `${path}.totals.lines`).map((line, index) => parseTotalsLine(line, `${path}.totals.lines[${index}]`)),
      items_count: nonNegativeInteger(totals.items_count, `${path}.totals.items_count`),
      lines_count: nonNegativeInteger(totals.lines_count, `${path}.totals.lines_count`),
      subtotal: decimalString(totals.subtotal, `${path}.totals.subtotal`),
      product_discount_total: decimalString(totals.product_discount_total, `${path}.totals.product_discount_total`),
      personalization_total: decimalString(totals.personalization_total, `${path}.totals.personalization_total`),
      coupon_discount: decimalString(totals.coupon_discount, `${path}.totals.coupon_discount`),
      ...Object.fromEntries(["affiliate_discount", "discount_total", "taxable_amount", "amount_due"].filter(key => Object.hasOwn(totals, key)).map(key => [key, decimalString(totals[key], `${path}.totals.${key}`)])),
      ...(totals.first_order_discount === undefined ? {} : { first_order_discount: firstOrderDiscount === null ? null : {
        percent: decimalString(firstOrderDiscount.percent, `${path}.totals.first_order_discount.percent`),
        amount: decimalString(firstOrderDiscount.amount, `${path}.totals.first_order_discount.amount`),
        order_number_in_offer: positiveInteger(firstOrderDiscount.order_number_in_offer, `${path}.totals.first_order_discount.order_number_in_offer`),
        orders_in_offer: positiveInteger(firstOrderDiscount.orders_in_offer, `${path}.totals.first_order_discount.orders_in_offer`),
      } }),
      ...(totals.first_order_discount_amount === undefined ? {} : { first_order_discount_amount: decimalString(totals.first_order_discount_amount, `${path}.totals.first_order_discount_amount`) }),
      ...(totals.free_shipping_by_products === undefined ? {} : { free_shipping_by_products: boolean(totals.free_shipping_by_products, `${path}.totals.free_shipping_by_products`) }),
      gift_wrap_fee: decimalString(totals.gift_wrap_fee, `${path}.totals.gift_wrap_fee`),
      shipping_fee: totals.shipping_fee === null ? null : decimalString(totals.shipping_fee, `${path}.totals.shipping_fee`),
      free_shipping: {
        enabled: boolean(freeShipping.enabled, `${path}.totals.free_shipping.enabled`),
        threshold:
          freeShipping.threshold === null
            ? null
            : decimalString(freeShipping.threshold, `${path}.totals.free_shipping.threshold`),
        qualifies: boolean(freeShipping.qualifies, `${path}.totals.free_shipping.qualifies`),
        remaining:
          freeShipping.remaining === null
            ? null
            : decimalString(freeShipping.remaining, `${path}.totals.free_shipping.remaining`),
      },
      total: decimalString(totals.total, `${path}.totals.total`),
      vat: {
        rate: decimalString(vat.rate, `${path}.totals.vat.rate`),
        included_amount: vatIncludedAmount(vat, `${path}.totals.vat`),
      },
      currency: string(totals.currency, `${path}.totals.currency`),
    },
    coupon: parseCoupon(source.coupon, `${path}.coupon`),
    gift: {
      is_gift: boolean(gift.is_gift, `${path}.gift.is_gift`),
      is_anonymous: boolean(gift.is_anonymous, `${path}.gift.is_anonymous`),
      gift_message: nullableString(gift.gift_message, `${path}.gift.gift_message`),
      ...(gift.sender_name === undefined ? {} : { sender_name: nullableString(gift.sender_name, `${path}.gift.sender_name`) }),
      ...(gift.card_text === undefined ? {} : { card_text: nullableString(gift.card_text, `${path}.gift.card_text`) }),
      ...(gift.hide_price === undefined ? {} : { hide_price: boolean(gift.hide_price, `${path}.gift.hide_price`) }),
      gift_wrap: boolean(gift.gift_wrap, `${path}.gift.gift_wrap`),
      recipient:
        gift.recipient === null
          ? null
          : parseGiftRecipient(gift.recipient, `${path}.gift.recipient`),
    },
  };
}

export function parseCartResponse(value: unknown): CartResponseDto {
  const source = record(value, "response");
  const rawMeta = source.meta;
  const meta = rawMeta == null || (Array.isArray(rawMeta) && rawMeta.length === 0)
    ? null
    : record(rawMeta, "response.meta");
  return {
    success: boolean(source.success, "response.success"),
    message: string(source.message, "response.message"),
    data: parseData(source.data, "response.data"),
    ...(meta && Object.hasOwn(meta, "guest_cart_discarded")
      ? { meta: { guest_cart_discarded: boolean(meta.guest_cart_discarded, "response.meta.guest_cart_discarded") } }
      : {}),
  };
}
