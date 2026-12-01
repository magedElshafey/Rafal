import type { AffiliateApplicationStatus } from "@/features/affiliate-program/types/affiliate-program.types";

export type AffiliateProgramResponseDto = {
  success: true;
  message?: string;
  data: {
    accepting: boolean;
    show_join_link: boolean;
    is_affiliate: boolean;
    discount_percent: number | string;
    terms_page: { id: number; slug: string; title: string } | null;
    my_application: { id: number; status: AffiliateApplicationStatus; rejection_reason: string | null; created_at: string } | null;
  };
};
