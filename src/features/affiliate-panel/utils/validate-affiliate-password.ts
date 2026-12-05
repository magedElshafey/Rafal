export type AffiliatePasswordValidation =
  | { ok: true }
  | {
      ok: false;
      fields: readonly ("password" | "passwordConfirmation")[];
    };

export function validateAffiliatePassword(
  password: string,
  passwordConfirmation: string,
): AffiliatePasswordValidation {
  const fields = new Set<"password" | "passwordConfirmation">();
  if (
    password.length < 8 ||
    password.length > 64 ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    fields.add("password");
  }
  if (passwordConfirmation !== password) {
    fields.add("passwordConfirmation");
  }
  return fields.size === 0
    ? { ok: true }
    : { ok: false, fields: [...fields] };
}
