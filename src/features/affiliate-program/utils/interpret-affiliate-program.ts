import type {
  AffiliateProgram,
  AffiliateProgramAudience,
  AffiliateProgramState,
} from "@/features/affiliate-program/types/affiliate-program.types";

// Consumes validated programme data. These facts deliberately do not choose a
// screen: a closed programme may still have pending/rejected/approved history.
export function interpretAffiliateProgram(
  programme: AffiliateProgram,
  audience: AffiliateProgramAudience,
): AffiliateProgramState {
  return {
    audience,
    availability: programme.accepting ? "open" : "closed",
    applicationStatus: programme.myApplication?.status ?? "none",
    isAffiliate: programme.isAffiliate,
    showJoinLink: programme.showJoinLink,
    termsAvailable: programme.termsPage !== null,
    eligibility: audience === "customer" && programme.accepting === true &&
      programme.showJoinLink === true && programme.isAffiliate === false &&
      programme.myApplication === null ? "eligible" : "blocked",
  };
}
