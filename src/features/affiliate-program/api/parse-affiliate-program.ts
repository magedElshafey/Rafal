import type { AffiliateProgramResponseDto } from "@/features/affiliate-program/api/affiliate-program-dto";
import { createRuntimeValidators } from "@/lib/api/runtime-validation";

export class AffiliateProgramContractError extends Error {
  constructor(path: string, expected: string) {
    super(`Invalid Affiliate Programme payload at "${path}": expected ${expected}.`);
    this.name = "AffiliateProgramContractError";
  }
}

const { parseRecord, parseBoolean, parseString, parseNonEmptyString } =
  createRuntimeValidators((path, expected) => new AffiliateProgramContractError(path, expected));

export function parseAffiliateProgramResponse(value: unknown): AffiliateProgramResponseDto {
  const response = parseRecord(value, "response");
  if (response.success !== true) {
    throw new AffiliateProgramContractError("response.success", "true");
  }
  const data = parseRecord(response.data, "response.data");
  const percent = data.discount_percent;
  if (!((typeof percent === "number" && Number.isFinite(percent) && percent >= 0) ||
    (typeof percent === "string" && /^\d+(?:\.\d+)?$/.test(percent) && Number.isFinite(Number(percent))))) {
    throw new AffiliateProgramContractError("response.data.discount_percent", "a finite non-negative number or decimal string");
  }

  let termsPage: AffiliateProgramResponseDto["data"]["terms_page"] = null;
  if (data.terms_page !== null) {
    const terms = parseRecord(data.terms_page, "response.data.terms_page");
    if (typeof terms.id !== "number" || !Number.isSafeInteger(terms.id) || terms.id <= 0) {
      throw new AffiliateProgramContractError("response.data.terms_page.id", "a positive safe integer");
    }
    termsPage = {
      id: terms.id,
      slug: parseNonEmptyString(terms.slug, "response.data.terms_page.slug"),
      title: parseNonEmptyString(terms.title, "response.data.terms_page.title"),
    };
  }

  let application: AffiliateProgramResponseDto["data"]["my_application"] = null;
  if (data.my_application !== null) {
    const source = parseRecord(data.my_application, "response.data.my_application");
    const status = source.status;
    if (status !== "pending" && status !== "rejected" && status !== "approved") {
      throw new AffiliateProgramContractError("response.data.my_application.status", "a confirmed application status");
    }
    application = { status };
  }

  return {
    success: true,
    message: parseString(response.message, "response.message"),
    data: {
      accepting: parseBoolean(data.accepting, "response.data.accepting"),
      show_join_link: parseBoolean(data.show_join_link, "response.data.show_join_link"),
      is_affiliate: parseBoolean(data.is_affiliate, "response.data.is_affiliate"),
      discount_percent: percent,
      terms_page: termsPage,
      my_application: application,
    },
  };
}
