import type {
  AffiliateAccountDto,
  AffiliateLoginResponseDto,
  AffiliateMeResponseDto,
  AffiliateNextStepResponseDto,
  AffiliateTermsDto,
  AffiliateTermsResponseDto,
} from "@/features/affiliate-panel/api/affiliate-panel-dto";
import type {
  AffiliateAccount,
  AffiliateIdentity,
  AffiliateNextStep,
  AffiliateTerms,
} from "@/features/affiliate-panel/types/affiliate-panel.types";
import { createRuntimeValidators } from "@/lib/api/runtime-validation";

export class AffiliatePanelContractError extends Error {
  constructor(path: string, expected: string) {
    super(`Invalid Affiliate Panel API payload at "${path}": expected ${expected}.`);
    this.name = "AffiliatePanelContractError";
  }
}

const {
  parseBoolean,
  parseNonEmptyString,
  parseNullableString,
  parseRecord,
  parseString,
} = createRuntimeValidators(
  (path, expected) => new AffiliatePanelContractError(path, expected),
);

function parsePositiveInteger(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) {
    throw new AffiliatePanelContractError(path, "a positive safe integer");
  }
  return value as number;
}

export function parseAffiliateNextStep(
  value: unknown,
  path: string,
): AffiliateNextStep {
  if (value === null || value === "change_password" || value === "accept_terms") {
    return value;
  }
  throw new AffiliatePanelContractError(
    path,
    '"change_password", "accept_terms", or null',
  );
}

function parseStatus(value: unknown, path: string): "active" | "suspended" {
  if (value === "active" || value === "suspended") return value;
  throw new AffiliatePanelContractError(path, '"active" or "suspended"');
}

function parseBankDetails(
  value: unknown,
  path: string,
): Record<string, unknown> | null {
  return value === null ? null : parseRecord(value, path);
}

function parseAffiliateAccount(value: unknown, path: string): AffiliateAccountDto {
  const source = parseRecord(value, path);
  return {
    id: parsePositiveInteger(source.id, `${path}.id`),
    name: parseNonEmptyString(source.name, `${path}.name`),
    email: parseNonEmptyString(source.email, `${path}.email`),
    phone: parseNonEmptyString(source.phone, `${path}.phone`),
    code: parseNonEmptyString(source.code, `${path}.code`),
    status: parseStatus(source.status, `${path}.status`),
    status_label: parseNonEmptyString(source.status_label, `${path}.status_label`),
    status_reason: parseNullableString(source.status_reason, `${path}.status_reason`),
    must_change_password: parseBoolean(
      source.must_change_password,
      `${path}.must_change_password`,
    ),
    bank_details: parseBankDetails(source.bank_details, `${path}.bank_details`),
  };
}

function parseEnvelope(value: unknown) {
  const source = parseRecord(value, "response");
  if (parseBoolean(source.success, "response.success") !== true) {
    throw new AffiliatePanelContractError("response.success", "true");
  }
  return {
    source,
    message: parseString(source.message, "response.message"),
  };
}

export function confirmAffiliateLogout(value: unknown): void {
  parseEnvelope(value);
}

export function parseAffiliateLoginResponse(
  value: unknown,
): AffiliateLoginResponseDto {
  const { source, message } = parseEnvelope(value);
  const data = parseRecord(source.data, "response.data");
  return {
    success: true,
    message,
    data: {
      token: parseNonEmptyString(data.token, "response.data.token"),
      affiliate: parseAffiliateAccount(
        data.affiliate,
        "response.data.affiliate",
      ),
      next_step: parseAffiliateNextStep(
        data.next_step,
        "response.data.next_step",
      ),
    },
  };
}

export function parseAffiliateMeResponse(value: unknown): AffiliateMeResponseDto {
  const { source, message } = parseEnvelope(value);
  const data = parseRecord(source.data, "response.data");
  return {
    success: true,
    message,
    data: {
      ...parseAffiliateAccount(data, "response.data"),
      programme_enabled: parseBoolean(
        data.programme_enabled,
        "response.data.programme_enabled",
      ),
      banner: parseNullableString(data.banner, "response.data.banner"),
      next_step: parseAffiliateNextStep(
        data.next_step,
        "response.data.next_step",
      ),
    },
  };
}

export function parseAffiliateNextStepResponse(
  value: unknown,
): AffiliateNextStepResponseDto {
  const { source, message } = parseEnvelope(value);
  const data = parseRecord(source.data, "response.data");
  return {
    success: true,
    message,
    data: {
      next_step: parseAffiliateNextStep(
        data.next_step,
        "response.data.next_step",
      ),
    },
  };
}

function parseTerms(value: unknown, path: string): AffiliateTermsDto {
  const source = parseRecord(value, path);
  return {
    page_id: parsePositiveInteger(source.page_id, `${path}.page_id`),
    title: parseNonEmptyString(source.title, `${path}.title`),
    content: parseString(source.content, `${path}.content`),
    accepted: parseBoolean(source.accepted, `${path}.accepted`),
    accepted_at: parseNullableString(source.accepted_at, `${path}.accepted_at`),
  };
}

export function parseAffiliateTermsResponse(
  value: unknown,
): AffiliateTermsResponseDto {
  const { source, message } = parseEnvelope(value);
  return {
    success: true,
    message,
    data:
      source.data === null
        ? null
        : parseTerms(source.data, "response.data"),
  };
}

export function mapAffiliateAccount(dto: AffiliateAccountDto): AffiliateAccount {
  return {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    phone: dto.phone,
    code: dto.code,
    status: dto.status,
    statusLabel: dto.status_label,
    statusReason: dto.status_reason,
    mustChangePassword: dto.must_change_password,
  };
}

export function mapAffiliateIdentity(
  dto: AffiliateMeResponseDto["data"],
): AffiliateIdentity {
  return {
    ...mapAffiliateAccount(dto),
    programmeEnabled: dto.programme_enabled,
    banner: dto.banner,
    nextStep: dto.next_step,
  };
}

export function mapAffiliateTerms(dto: AffiliateTermsDto): AffiliateTerms {
  return {
    pageId: dto.page_id,
    title: dto.title,
    content: dto.content,
    accepted: dto.accepted,
    acceptedAt: dto.accepted_at,
  };
}
