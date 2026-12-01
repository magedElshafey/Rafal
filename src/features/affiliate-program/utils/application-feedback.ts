import { applicationFields, type ApplicationErrors } from "../types/affiliate-application.types";

// Only bounded plain business feedback is suitable for customer presentation.
export function safeApplicationMessage(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim() || value.length > 1000 ||
    /[<>\u0000-\u0008]|SQLSTATE|stack trace|exception|vendor[\\/]|\bat\s+\S+\s*\(/i.test(value)) return undefined;
  return value.trim();
}

export function applicationFieldErrors(value: unknown): ApplicationErrors {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const errors: ApplicationErrors = {};
  for (const [key, messages] of Object.entries(value)) {
    const field = applicationFields.find(field => field === key || (field === "other_accounts" && /^other_accounts\.[0-2]$/.test(key)));
    const message = Array.isArray(messages) ? safeApplicationMessage(messages[0]) : undefined;
    if (field && message) errors[field] = message;
  }
  return errors;
}
