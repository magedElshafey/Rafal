// Deterministic local identities only. No OTP delivery or external services.
const users = new Map([
  ["+966501234567", { id: 901, first_name: "Demo", last_name: "Customer", email: "demo-sa@example.invalid", phone: "+966501234567", profile_complete: true, created_at: "2026-01-01T00:00:00Z" }],
  ["+971501234567", { id: 902, first_name: null, last_name: null, email: null, phone: "+971501234567", profile_complete: false, created_at: "2026-01-01T00:00:00Z" }],
]);

export function mockCustomer(request) {
  const match = /^Bearer rafal-local-customer-(901|902)$/.exec(request.headers.authorization ?? "");
  return match ? [...users.values()].find(({ id }) => id === Number(match[1])) : null;
}

export async function mockCustomerRequest(request, url, readBody, ok, fail) {
  if (!url.pathname.startsWith("/auth/")) return false;
  const user = mockCustomer(request);
  if (url.pathname === "/auth/me" && request.method === "GET") {
    if (user) ok(user); else fail(401, "fixture-auth-required");
  } else if (/^\/auth\/phone\/otp\/(request|verify)$/.test(url.pathname) && request.method === "POST") {
    const body = await readBody(request, "application/json");
    const customer = users.get(body.phone);
    if (!customer) fail(422, "synthetic-phone-required");
    else if (url.pathname.endsWith("/request")) ok(null);
    else if (body.otp !== "123456") fail(422, "invalid-otp");
    else ok({ user: customer, token: `rafal-local-customer-${customer.id}`, profile_complete: customer.profile_complete });
  } else if (url.pathname === "/auth/complete-profile" && request.method === "POST") {
    if (!user) fail(401, "fixture-auth-required");
    else {
      const form = await readBody(request, "multipart/form-data");
      if (form.get("phone") !== user.phone || !form.get("first_name") || !form.get("last_name") || (!user.profile_complete && form.get("terms_accepted") !== "1")) fail(422, "invalid-profile");
      else {
        Object.assign(user, { first_name: form.get("first_name"), last_name: form.get("last_name"), profile_complete: true });
        if (form.has("email")) user.email = form.get("email") || null;
        ok(user);
      }
    }
  } else fail(405, "method-not-supported");
  return true;
}
