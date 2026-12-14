"use server";

import { clearAccessToken, clearPendingOtpPhone } from "@/features/auth/server/auth-session";

export async function cancelPendingRegistration(): Promise<{ ok: boolean }> {
  try {
    await clearAccessToken();
    await clearPendingOtpPhone();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
