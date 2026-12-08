import type {
  AccountProfileInput,
  AccountProfileValidationErrors,
} from "@/features/account/profile/types/account-profile.types";
import { normalizeStoreMobile } from "@/lib/phone/store-mobile";

export function validateAccountProfile(
  profile: AccountProfileInput,
): AccountProfileValidationErrors {
  const errors: AccountProfileValidationErrors = {};

  if (!profile.firstName.trim()) errors.firstName = "required";
  if (!profile.lastName.trim()) errors.lastName = "required";

  const phone = profile.phone.trim();
  if (!phone) errors.phone = "required";
  else if (!normalizeStoreMobile(phone)) errors.phone = "phone";

  const email = profile.email.trim();
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    errors.email = "invalid";
  }

  return errors;
}
