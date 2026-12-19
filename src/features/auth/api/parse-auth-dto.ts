import type {
  AuthMessageResponseDto,
  AuthUserDto,
  AuthUserResponseDto,
  VerifyOtpResponseDto,
} from "@/features/auth/api/auth-dto";
import type { AuthenticatedUser } from "@/features/auth/types/authenticated-user.types";
import { createRuntimeValidators } from "@/lib/api/runtime-validation";

export class AuthContractError extends Error {
  constructor(path: string, expected: string) {
    super(`Invalid Auth API payload at "${path}": expected ${expected}.`);
    this.name = "AuthContractError";
  }
}

const {
  parseBoolean,
  parseNonEmptyString,
  parseNullableString,
  parseRecord,
  parseString,
} = createRuntimeValidators(
  (path, expected) => new AuthContractError(path, expected),
);

function positiveInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new AuthContractError(path, "a positive integer");
  }
  return value;
}

function percent(value: unknown, path: string): string {
  const text = parseString(value, path);
  if (!/^\d+(?:\.\d+)?$/.test(text) || Number(text) > 100) throw new AuthContractError(path, "a percentage from 0 to 100");
  return text;
}

function parseFirstOrdersDiscount(value: unknown, path: string): AuthUserDto["first_orders_discount"] {
  if (value === undefined || value === null) return value;
  try {
    const source = parseRecord(value, path);
    return {
      eligible: parseBoolean(source.eligible, `${path}.eligible`),
      percent: percent(source.percent, `${path}.percent`),
      remaining_orders: nonNegativeInteger(source.remaining_orders, `${path}.remaining_orders`),
    };
  } catch {
    console.error("[auth:first-orders-contract] Promotional metadata is invalid.");
    return null;
  }
}

function parseUser(value: unknown, path: string): AuthUserDto {
  const source = parseRecord(value, path);
  const firstOrdersDiscount = parseFirstOrdersDiscount(source.first_orders_discount, `${path}.first_orders_discount`);
  return {
    id: positiveInteger(source.id, `${path}.id`),
    first_name: parseNullableString(source.first_name, `${path}.first_name`),
    last_name: parseNullableString(source.last_name, `${path}.last_name`),
    email: parseNullableString(source.email, `${path}.email`),
    phone: parseNonEmptyString(source.phone, `${path}.phone`),
    profile_complete: parseBoolean(
      source.profile_complete,
      `${path}.profile_complete`,
    ),
    created_at: parseNonEmptyString(source.created_at, `${path}.created_at`),
    ...(firstOrdersDiscount === undefined ? {} : { first_orders_discount: firstOrdersDiscount }),
  };
}

function nonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new AuthContractError(path, "a non-negative integer");
  return value;
}

export function parseAuthMessageResponse(
  value: unknown,
): AuthMessageResponseDto {
  const source = parseRecord(value, "response");
  return {
    success: parseBoolean(source.success, "response.success"),
    message: parseString(source.message, "response.message"),
  };
}

export function parseVerifyOtpResponse(value: unknown): VerifyOtpResponseDto {
  const source = parseRecord(value, "response");
  const data = parseRecord(source.data, "response.data");
  const user = parseUser(data.user, "response.data.user");
  const profileComplete = parseBoolean(
    data.profile_complete,
    "response.data.profile_complete",
  );
  return {
    success: parseBoolean(source.success, "response.success"),
    message: parseString(source.message, "response.message"),
    data: {
      user,
      token: parseNonEmptyString(data.token, "response.data.token"),
      profile_complete: profileComplete,
    },
  };
}

export function parseAuthUserResponse(value: unknown): AuthUserResponseDto {
  const source = parseRecord(value, "response");
  return {
    success: parseBoolean(source.success, "response.success"),
    message: parseString(source.message, "response.message"),
    data: parseUser(source.data, "response.data"),
  };
}

export function mapAuthUser(dto: AuthUserDto): AuthenticatedUser {
  return {
    id: String(dto.id),
    firstName: dto.first_name ?? "",
    lastName: dto.last_name ?? "",
    email: dto.email,
    phone: dto.phone,
    profileComplete: dto.profile_complete,
    createdAt: dto.created_at,
    ...(dto.first_orders_discount === undefined ? {} : { firstOrdersDiscount: dto.first_orders_discount === null ? null : {
      eligible: dto.first_orders_discount.eligible,
      percent: dto.first_orders_discount.percent,
      remainingOrders: dto.first_orders_discount.remaining_orders,
    } }),
  };
}
