import type { AffiliateNextStep } from "@/features/affiliate-panel/types/affiliate-panel.types";

export function affiliateStepPath(nextStep: AffiliateNextStep) {
  if (nextStep === "change_password") return "/affiliate/change-password" as const;
  if (nextStep === "accept_terms") return "/affiliate/terms" as const;
  return "/affiliate/dashboard" as const;
}
