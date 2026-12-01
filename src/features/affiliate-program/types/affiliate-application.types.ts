import type { AffiliateProgram } from "./affiliate-program.types";

export const affiliatePlatforms = ["instagram", "tiktok", "snapchat", "x", "youtube", "website", "other"] as const;
export const affiliateFollowers = ["lt_1k", "1k_10k", "10k_50k", "50k_100k", "gt_100k"] as const;
export type AffiliateApplicationInput = {
  email: string;
  platform: (typeof affiliatePlatforms)[number];
  account_handle: string;
  followers_range: (typeof affiliateFollowers)[number];
  other_accounts: string[];
  promotion_plan?: string;
  suggested_code?: string;
  terms_accepted: true;
};
export const applicationFields = ["email", "platform", "account_handle", "followers_range", "other_accounts", "promotion_plan", "suggested_code", "terms_accepted"] as const;
export type ApplicationField = (typeof applicationFields)[number];
export type ApplicationErrors = Partial<Record<ApplicationField, string>>;
export type ApplicationResult = {
  kind: "success" | "validation" | "closed" | "conflict" | "rateLimited" | "unauthorized" | "unavailable" | "uncertain" | "reconciled" | "termsUnavailable";
  programme?: AffiliateProgram;
  message?: string;
  fieldErrors?: ApplicationErrors;
};
