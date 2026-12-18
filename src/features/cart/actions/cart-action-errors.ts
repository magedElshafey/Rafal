import "server-only";

import { GuestCartSessionError } from "@/features/cart/server/guest-cart-session";
import type { CartMutationError } from "@/features/cart/types/cart.types";
import { ApiError } from "@/lib/api/api-error";

function validationFields(details: unknown): readonly string[] {
  if (typeof details !== "object" || details === null || Array.isArray(details)) return [];
  return Object.keys(details as Record<string, unknown>);
}

// Only customer-facing text from cart validation may cross the Server Action boundary.
function cartValidationMessage(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const text = value.trim();
  if (!text || text.length > 300 || !/^[\p{L}\p{M}\p{N} .,،؛!?؟:'’"()%-]+$/u.test(text)) return;
  const internal = /\berror:|[a-z]+error\b|sql|exception|stack trace|traceback|database|server error|syntax error|internal error|undefined|unexpected|connection|constraint violation|\b(?:php|laravel|debug|config|redis|pdo|hostname|null pointer)\b/i;
  const sensitive = /token|bearer|secret|credential|password|authenticat|authoriz|api[ -]?key|private key|authentication|permission denied|access denied|login|session|\botp\b|كلمة المرور|رمز الدخول|المصادقة|قاعدة البيانات/i;
  if (internal.test(text) || sensitive.test(text) || /[a-z\d-]{32,}|\b(?:select|insert|delete|update|drop)\b.*\b(?:from|into|set|where|table)\b/i.test(text)) return;
  if (/^(?:validation (?:failed|error)|the given data was invalid|invalid (?:input|data)|unprocessable (?:content|entity)|request failed.*|البيانات المدخلة غير صحيحة|فشل التحقق من البيانات)[.!]?$/i.test(text)) return;
  return text;
}

function rejectionMessage(error: ApiError): string | undefined {
  const top = cartValidationMessage(error.message);
  if (top && /quantity|units?|stock|cart|product|variant|personali[sz]|engraving|item|warehouse|delivery|maximum|limit|only.{0,20}add|only.{0,12}allowed|كمية|كميّة|كميات|السلة|سلة|المخزون|المنتج|التخصيص|النقش|التوصيل|الحد|قطع|وحدات/.test(top.toLowerCase())) return top;

  const fields = ["quantity", "product_variant_id", "city_id", "personalization_text", "personalization_language"];
  for (const source of [error.details, error.fieldErrors]) {
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    for (const field of fields) {
      const value = (source as Record<string, unknown>)[field];
      for (const candidate of Array.isArray(value) ? value : [value]) {
        const message = cartValidationMessage(candidate);
        if (message) return message;
      }
    }
  }
}

export function mapCartActionError(error: unknown): CartMutationError {
  if (error instanceof GuestCartSessionError) return { code: "cart-session-failure" };
  if (error instanceof ApiError) {
    if (error.status === 409) return { code: "cart-country-conflict" };
    if (error.status === 404) return { code: "line-not-found" };
    if (error.status === 422) {
      const details = error.details;
      if (details && typeof details === "object" && !Array.isArray(details)) {
        const { code, max_quantity: maxQuantity } = details as Record<string, unknown>;
        if (code === "max_order_quantity" && typeof maxQuantity === "number" && Number.isSafeInteger(maxQuantity) && maxQuantity >= 0) {
          return { code: "quantity-limit-exceeded", maxOrderQuantity: maxQuantity };
        }
      }
      const fields = validationFields(error.details);
      const message = rejectionMessage(error);
      const feedback = message ? { message } : {};
      if (fields.some((field) => field.startsWith("personalization_"))) {
        return { code: "invalid-personalization", ...feedback };
      }
      return { code: "validation-rejected", fields, ...feedback };
    }
  }
  return { code: "service-unavailable" };
}
