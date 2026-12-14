export type AffiliateNextStep = "change_password" | "accept_terms" | null;

export type AffiliateAccount = {
  id: number;
  name: string;
  email: string;
  phone: string;
  code: string;
  status: "active" | "suspended";
  statusLabel: string;
  statusReason: string | null;
  mustChangePassword: boolean;
};

export type AffiliateIdentity = AffiliateAccount & {
  programmeEnabled: boolean;
  banner: string | null;
  nextStep: AffiliateNextStep;
};

export type AffiliateTerms = {
  pageId: number;
  title: string;
  content: string;
  accepted: boolean;
  acceptedAt: string | null;
};

export type AffiliateActionErrorCode =
  | "invalid-input"
  | "invalid-credentials"
  | "rate-limited"
  | "unauthorized"
  | "terms-required"
  | "terms-review-required"
  | "service-unavailable";

export type AffiliateActionFailure = {
  ok: false;
  error: {
    code: AffiliateActionErrorCode;
    message?: string;
    fields?: readonly ("email" | "currentPassword" | "password" | "passwordConfirmation")[];
  };
};

export type AffiliateOnboardingResult =
  | { ok: true; nextStep: AffiliateNextStep }
  | AffiliateActionFailure;
