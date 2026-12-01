export type AffiliateApplicationStatus = "pending" | "rejected" | "approved";

export type AffiliateProgram = {
  accepting: boolean;
  showJoinLink: boolean;
  isAffiliate: boolean;
  // The guide uses a decimal string; historical live responses also use numbers.
  discountPercent: number | string;
  termsPage: { id: number; slug: string; title: string } | null;
  myApplication: {
    id: number;
    status: AffiliateApplicationStatus;
    rejectionReason: string | null;
    createdAt: string;
  } | null;
};

export type AffiliateProgramAudience = "guest" | "customer";

export type AffiliateProgramState = {
  audience: AffiliateProgramAudience;
  availability: "open" | "closed";
  applicationStatus: AffiliateApplicationStatus | "none";
  isAffiliate: boolean;
  showJoinLink: boolean;
  termsAvailable: boolean;
  // Presentation eligibility only, never submission authorization or consent.
  eligibility: "eligible" | "blocked";
};
