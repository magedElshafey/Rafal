import type { AffiliateNextStep } from "@/features/affiliate-panel/types/affiliate-panel.types";

export const affiliatePanelEndpoints = {
  login: "/affiliate/auth/login",
  logout: "/affiliate/auth/logout",
  me: "/affiliate/me",
  password: "/affiliate/password",
  terms: "/affiliate/terms",
} as const;

export type AffiliateAccountDto = {
  id: number;
  name: string;
  email: string;
  phone: string;
  code: string;
  status: "active" | "suspended";
  status_label: string;
  status_reason: string | null;
  must_change_password: boolean;
  bank_details: Record<string, unknown> | null;
};

export type AffiliateLoginDto = { email: string; password: string };
export type AffiliatePasswordDto = {
  password: string;
  password_confirmation: string;
};
export type AffiliateCurrentPasswordDto = AffiliatePasswordDto & {
  current_password: string;
};

export type AffiliateLoginResponseDto = {
  success: true;
  message: string;
  data: {
    token: string;
    affiliate: AffiliateAccountDto;
    next_step: AffiliateNextStep;
  };
};

export type AffiliateMeResponseDto = {
  success: true;
  message: string;
  data: AffiliateAccountDto & {
    programme_enabled: boolean;
    banner: string | null;
    next_step: AffiliateNextStep;
  };
};

export type AffiliateNextStepResponseDto = {
  success: true;
  message: string;
  data: { next_step: AffiliateNextStep };
};

export type AffiliateTermsDto = {
  page_id: number;
  title: string;
  content: string;
  accepted: boolean;
  accepted_at: string | null;
};

export type AffiliateTermsResponseDto = {
  success: true;
  message: string;
  data: AffiliateTermsDto | null;
};
