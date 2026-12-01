import { affiliateFollowers, affiliatePlatforms, applicationFields, type AffiliateApplicationInput, type ApplicationField } from "../types/affiliate-application.types";

export function validateAffiliateApplication(value: unknown):
  | { ok: true; input: AffiliateApplicationInput }
  | { ok: false; fields: ApplicationField[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, fields: [...applicationFields] };
  const source = value as Record<string, unknown>;
  const fields: ApplicationField[] = [];
  const text = (key: string) => typeof source[key] === "string" ? source[key].trim() : "";
  const email = text("email").toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.push("email");
  const platform = text("platform");
  if (!affiliatePlatforms.some(item => item === platform)) fields.push("platform");
  const account_handle = text("account_handle");
  if (account_handle.length < 2 || account_handle.length > 200) fields.push("account_handle");
  const followers_range = text("followers_range");
  if (!affiliateFollowers.some(item => item === followers_range)) fields.push("followers_range");
  const accounts = source.other_accounts === undefined ? [] : source.other_accounts;
  if (!Array.isArray(accounts) || accounts.length > 3 || accounts.some(item => typeof item !== "string" || item.trim().length > 200)) fields.push("other_accounts");
  const promotion_plan = text("promotion_plan");
  if ((source.promotion_plan !== undefined && typeof source.promotion_plan !== "string") || promotion_plan.length > 500) fields.push("promotion_plan");
  const suggested_code = text("suggested_code");
  if ((source.suggested_code !== undefined && typeof source.suggested_code !== "string") || (suggested_code && !/^[A-Za-z0-9]{4,20}$/.test(suggested_code))) fields.push("suggested_code");
  if (source.terms_accepted !== true) fields.push("terms_accepted");
  if (fields.length) return { ok: false, fields };
  return { ok: true, input: {
    email, platform: platform as AffiliateApplicationInput["platform"], account_handle,
    followers_range: followers_range as AffiliateApplicationInput["followers_range"],
    other_accounts: (accounts as string[]).map(item => item.trim()).filter(Boolean),
    ...(promotion_plan ? { promotion_plan } : {}), ...(suggested_code ? { suggested_code } : {}), terms_accepted: true,
  } };
}
