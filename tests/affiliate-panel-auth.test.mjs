import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const plain = (value) => JSON.parse(JSON.stringify(value));

const account = {
  id: 3,
  name: "Synthetic Affiliate",
  email: "affiliate@example.test",
  phone: "+966500000000",
  code: "SYNTH10",
  status: "active",
  status_label: "Active",
  status_reason: null,
  must_change_password: true,
  bank_details: null,
};
const loginEnvelope = (next_step = "change_password") => ({
  success: true,
  message: "Synthetic login",
  data: { token: "synthetic-affiliate-secret", affiliate: account, next_step },
});
const meEnvelope = (next_step = null, patch = {}) => ({
  success: true,
  message: "Synthetic identity",
  data: {
    ...account,
    must_change_password: next_step === "change_password",
    programme_enabled: true,
    banner: null,
    next_step,
    ...patch,
  },
});
const stepEnvelope = (next_step = null) => ({
  success: true,
  message: "Synthetic next step",
  data: { next_step },
});
const termsEnvelope = (data = {
  page_id: 9,
  title: "Synthetic terms",
  content: "<p>Terms</p>",
  accepted: false,
  accepted_at: null,
}) => ({ success: true, message: "Synthetic terms", data });

function harness(overrides = {}) {
  const state = {
    affiliateToken: null,
    customerToken: "synthetic-customer-session",
    calls: [],
    cookieWrites: [],
    responses: new Map(),
  };
  const modules = new Map();

  function responseFor(url) {
    const pathname = new URL(url).pathname;
    return state.responses.get(pathname) ?? { status: 200, payload: meEnvelope() };
  }

  function load(relative) {
    const base = path.resolve(root, relative);
    const filename = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
    assert.ok(filename, `Resolve ${relative}`);
    if (modules.has(filename)) return modules.get(filename).exports;
    const loaded = { exports: {} };
    modules.set(filename, loaded);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    vm.runInNewContext(outputText, {
      module: loaded,
      exports: loaded.exports,
      URL,
      Headers,
      FormData,
      Response,
      AbortSignal,
      DOMException,
      setTimeout,
      process: { env: { NODE_ENV: "test" } },
      fetch: async (url, options = {}) => {
        state.calls.push({ url: String(url), ...options });
        const { status, payload } = responseFor(String(url));
        return Response.json(payload, { status });
      },
      require: (specifier) => {
        if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
        if (specifier === "server-only") return {};
        if (specifier === "next/headers") {
          return {
            cookies: async () => ({
              get: (name) => {
                if (name === "rafal_affiliate_access_token" && state.affiliateToken) {
                  return { value: state.affiliateToken };
                }
                if (name === "rafal_auth_access_token" && state.customerToken) {
                  return { value: state.customerToken };
                }
                return undefined;
              },
              set: (name, value, options) => {
                state.cookieWrites.push({ name, value, options });
                if (name === "rafal_affiliate_access_token") {
                  state.affiliateToken = options.maxAge === 0 ? null : value;
                }
              },
            }),
          };
        }
        if (specifier === "next-intl") {
          return { hasLocale: (locales, value) => locales.includes(value) };
        }
        if (specifier === "@/config/server-env") {
          return { serverEnv: { apiBaseUrl: new URL("https://synthetic.invalid/api/v1") } };
        }
        if (specifier === "@/i18n/routing") {
          return { routing: { locales: ["ar", "en"], defaultLocale: "ar" } };
        }
        if (specifier === "@/i18n/navigation") {
          return {
            redirect: (destination) => {
              const error = new Error("Synthetic redirect");
              error.destination = destination;
              throw error;
            },
          };
        }
        if (specifier.startsWith("@/")) return load(`src/${specifier.slice(2)}`);
        if (specifier.startsWith(".")) {
          return load(path.resolve(path.dirname(filename), specifier));
        }
        return require(specifier);
      },
    }, { filename });
    return loaded.exports;
  }

  return { load, state };
}

test("synthetic login, identity, terms, and next-step contracts parse strictly", () => {
  const { load } = harness();
  const parser = load("src/features/affiliate-panel/api/parse-affiliate-panel-dto");
  assert.deepEqual(plain(parser.parseAffiliateLoginResponse(loginEnvelope())), loginEnvelope());
  assert.deepEqual(plain(parser.parseAffiliateMeResponse(meEnvelope("accept_terms"))), meEnvelope("accept_terms"));
  assert.deepEqual(plain(parser.parseAffiliateTermsResponse(termsEnvelope())), termsEnvelope());
  assert.deepEqual(plain(parser.parseAffiliateTermsResponse(termsEnvelope(null))), termsEnvelope(null));
  assert.deepEqual(plain(parser.parseAffiliateNextStepResponse(stepEnvelope())), stepEnvelope());

  for (const nextStep of ["dashboard", "CHANGE_PASSWORD", undefined, 1]) {
    const malformed = loginEnvelope();
    malformed.data.next_step = nextStep;
    assert.throws(
      () => parser.parseAffiliateLoginResponse(malformed),
      { name: "AffiliatePanelContractError" },
    );
  }
  for (const patch of [
    { status: "disabled" },
    { must_change_password: "true" },
    { bank_details: [] },
    { id: 0 },
  ]) {
    assert.throws(
      () => parser.parseAffiliateMeResponse(meEnvelope(null, patch)),
      { name: "AffiliatePanelContractError" },
    );
  }
});

test("affiliate adapters use isolated bearer identity, locale headers, no-store reads, and no mutation retries", async () => {
  const { load, state } = harness();
  const api = load("src/features/affiliate-panel/api/affiliate-panel-api.server");
  state.responses.set("/api/v1/affiliate/auth/login", { status: 200, payload: loginEnvelope() });
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope() });
  state.responses.set("/api/v1/affiliate/terms", { status: 200, payload: termsEnvelope() });

  await api.loginAffiliateDto("ar", { email: account.email, password: "Synthetic1" });
  await api.getAffiliateMeDto("en", "affiliate-only-token");
  await api.getAffiliateTermsDto("ar", "affiliate-only-token");

  const [login, me, terms] = state.calls;
  assert.equal(login.url, "https://synthetic.invalid/api/v1/affiliate/auth/login");
  assert.equal(login.method, "POST");
  assert.equal(login.headers.get("Authorization"), null);
  assert.equal(me.headers.get("Authorization"), "Bearer affiliate-only-token");
  assert.equal(me.headers.get("Accept-Language"), "en");
  assert.equal(me.headers.get("X-Locale"), "en");
  assert.equal(me.cache, "no-store");
  assert.equal(terms.cache, "no-store");
  assert.equal(state.customerToken, "synthetic-customer-session");
});

test("login stores only the independent HttpOnly Affiliate cookie and never returns the token", async () => {
  const { load, state } = harness();
  state.responses.set("/api/v1/affiliate/auth/login", { status: 200, payload: loginEnvelope("change_password") });
  const result = await load("src/features/affiliate-panel/actions/login-affiliate").loginAffiliate(
    { email: " Affiliate@Example.Test ", password: "Synthetic1" },
    "en",
  );
  assert.deepEqual(plain(result), { ok: true, nextStep: "change_password" });
  assert.equal(JSON.stringify(result).includes("synthetic-affiliate-secret"), false);
  assert.equal(state.cookieWrites.length, 1);
  assert.equal(state.cookieWrites[0].name, "rafal_affiliate_access_token");
  assert.equal(state.cookieWrites[0].options.httpOnly, true);
  assert.equal(state.cookieWrites[0].options.sameSite, "lax");
  assert.equal(state.customerToken, "synthetic-customer-session");
  assert.equal(JSON.parse(state.calls[0].body).email, "affiliate@example.test");
});

test("invalid credentials and rate limits are distinct and never create a session", async () => {
  for (const [status, code] of [[401, "invalid-credentials"], [429, "rate-limited"]]) {
    const { load, state } = harness();
    state.responses.set("/api/v1/affiliate/auth/login", {
      status,
      payload: { success: false, message: `Synthetic ${status}`, errors: {} },
    });
    const result = await load("src/features/affiliate-panel/actions/login-affiliate").loginAffiliate(
      { email: account.email, password: "Wrong1" },
      "ar",
    );
    assert.equal(result.ok, false);
    assert.equal(result.error.code, code);
    assert.equal(state.cookieWrites.length, 0);
  }
});

test("forced password validation enforces length, letter, digit, and confirmation", () => {
  const { load } = harness();
  const { validateAffiliatePassword } = load("src/features/affiliate-panel/utils/validate-affiliate-password");
  for (const password of ["short1", "12345678", "abcdefgh", "a".repeat(64) + "1"]) {
    const result = validateAffiliatePassword(password, password);
    assert.equal(result.ok, false);
    assert.equal(result.fields.includes("password"), true);
  }
  assert.deepEqual(plain(validateAffiliatePassword("NewPass1", "Different1")), {
    ok: false,
    fields: ["passwordConfirmation"],
  });
  assert.deepEqual(plain(validateAffiliatePassword("NewPass1", "NewPass1")), { ok: true });
});

test("password and terms actions re-authorize with /me and follow backend next_step", async () => {
  const passwordHarness = harness();
  passwordHarness.state.affiliateToken = "affiliate-only-token";
  passwordHarness.state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("change_password") });
  passwordHarness.state.responses.set("/api/v1/affiliate/password", { status: 200, payload: stepEnvelope("accept_terms") });
  const passwordResult = await passwordHarness.load("src/features/affiliate-panel/actions/change-affiliate-password").changeAffiliatePassword(
    { password: "NewPass1", passwordConfirmation: "NewPass1" },
    "en",
  );
  assert.deepEqual(plain(passwordResult), { ok: true, nextStep: "accept_terms" });
  assert.deepEqual(JSON.parse(passwordHarness.state.calls[1].body), {
    password: "NewPass1",
    password_confirmation: "NewPass1",
  });
  assert.equal(JSON.parse(passwordHarness.state.calls[1].body).current_password, undefined);

  const termsHarness = harness();
  termsHarness.state.affiliateToken = "affiliate-only-token";
  termsHarness.state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("accept_terms") });
  termsHarness.state.responses.set("/api/v1/affiliate/terms", { status: 200, payload: stepEnvelope(null) });
  const termsResult = await termsHarness.load("src/features/affiliate-panel/actions/accept-affiliate-terms").acceptAffiliateTerms(
    { accepted: true },
    "ar",
  );
  assert.deepEqual(plain(termsResult), { ok: true, nextStep: null });
  assert.equal(termsHarness.state.calls[1].body, undefined);
  assert.equal(termsHarness.state.calls[1].method, "POST");
});

test("explicit consent is required and a 401 clears only the Affiliate cookie", async () => {
  const { load, state } = harness();
  state.affiliateToken = "expired-affiliate-token";
  const missingConsent = await load("src/features/affiliate-panel/actions/accept-affiliate-terms").acceptAffiliateTerms(
    { accepted: false },
    "en",
  );
  assert.equal(missingConsent.error.code, "terms-required");
  assert.equal(state.calls.length, 0);

  state.responses.set("/api/v1/affiliate/me", {
    status: 401,
    payload: { success: false, message: "Synthetic expired", errors: {} },
  });
  const result = await load("src/features/affiliate-panel/actions/change-affiliate-password").changeAffiliatePassword(
    { password: "NewPass1", passwordConfirmation: "NewPass1" },
    "en",
  );
  assert.equal(result.error.code, "unauthorized");
  assert.equal(state.affiliateToken, null);
  assert.equal(state.customerToken, "synthetic-customer-session");
  assert.equal(state.cookieWrites.every((write) => write.name === "rafal_affiliate_access_token"), true);
});

test("logout attempts remote revocation, always clears locally, and reports local-only cleanup", async () => {
  const { load, state } = harness();
  state.affiliateToken = "affiliate-only-token";
  state.responses.set("/api/v1/affiliate/auth/logout", {
    status: 503,
    payload: { success: false, message: "Synthetic outage", errors: {} },
  });
  const formData = new FormData();
  formData.set("locale", "en");
  await assert.rejects(
    () => load("src/features/affiliate-panel/actions/logout-affiliate").logoutAffiliate(formData),
    (error) => {
      assert.deepEqual(plain(error.destination), {
        href: {
          pathname: "/affiliate/login",
          query: { state: "local-logout" },
        },
        locale: "en",
      });
      return true;
    },
  );
  assert.equal(state.calls[0].headers.get("Authorization"), "Bearer affiliate-only-token");
  assert.equal(state.calls[0].method, "POST");
  assert.equal(state.affiliateToken, null);
  assert.equal(state.customerToken, "synthetic-customer-session");
});

test("documented onboarding 403 next_step is interpreted without becoming an auth failure", () => {
  const { load } = harness();
  const { ApiError } = load("src/lib/api/api-error");
  const { getAffiliateNextStepFromError } = load("src/features/affiliate-panel/server/affiliate-boundary");
  const error = new ApiError({
    status: 403,
    message: "Synthetic onboarding",
    details: { next_step: "accept_terms" },
  });
  assert.equal(getAffiliateNextStepFromError(error), "accept_terms");
  assert.equal(getAffiliateNextStepFromError(new ApiError({ status: 401, message: "Expired" })), undefined);
});

test("suspended Affiliates remain authenticated and preserve the backend banner", async () => {
  const { load, state } = harness();
  state.affiliateToken = "suspended-affiliate-token";
  state.responses.set("/api/v1/affiliate/me", {
    status: 200,
    payload: meEnvelope(null, {
      status: "suspended",
      status_label: "Suspended",
      status_reason: "Synthetic review",
      banner: "Synthetic suspended banner",
    }),
  });
  const session = await load("src/features/affiliate-panel/server/affiliate-boundary").readAffiliateSession("en");
  assert.equal(session.state, "authenticated");
  assert.equal(session.affiliate.status, "suspended");
  assert.equal(session.affiliate.banner, "Synthetic suspended banner");
});

test("Arabic and English Affiliate namespaces are complete and protected routes contain server gates", () => {
  const ar = JSON.parse(readFileSync(path.join(root, "src/messages/ar/affiliate-panel.json"), "utf8"));
  const en = JSON.parse(readFileSync(path.join(root, "src/messages/en/affiliate-panel.json"), "utf8"));
  assert.deepEqual(Object.keys(ar), Object.keys(en));
  assert.deepEqual(Object.keys(ar.login), Object.keys(en.login));
  assert.deepEqual(Object.keys(ar.changePassword), Object.keys(en.changePassword));
  assert.deepEqual(Object.keys(ar.terms), Object.keys(en.terms));
  for (const route of ["change-password", "terms", "dashboard"]) {
    const source = readFileSync(path.join(root, `src/app/[locale]/(affiliate)/affiliate/${route}/page.tsx`), "utf8");
    assert.match(source, /requireAffiliate\(locale\)/);
    assert.match(source, /enforceAffiliateStep\(/);
  }
});

test("a delayed invalid-session login page leaves a newer Affiliate session intact", async () => {
  const effects = [];
  const { load, state } = harness({
    react: { useEffect: (effect) => effects.push(effect) },
    "next-intl/server": { getTranslations: async () => (key) => key },
    "@/components/shared/AppLogo": { __esModule: true, default: "span" },
    "@/components/shell/auth/AuthCard": { AuthCard: "section" },
    "@/features/affiliate-panel/components/affiliate-login-form": { AffiliateLoginForm: () => null },
  });
  const page = load("src/app/[locale]/(affiliate)/affiliate/login/page").default;
  const props = {
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve({ state: "session-expired" }),
  };
  state.affiliateToken = "synthetic-expired-affiliate";
  state.responses.set("/api/v1/affiliate/me", {
    status: 401,
    payload: { success: false, message: "Synthetic expired" },
  });
  const stalePage = await page(props);

  state.responses.set("/api/v1/affiliate/auth/login", { status: 200, payload: loginEnvelope(null) });
  const { loginAffiliate } = load("src/features/affiliate-panel/actions/login-affiliate");
  assert.equal((await loginAffiliate({ email: account.email, password: "Synthetic1" }, "en")).ok, true);
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope() });

  // Simulate the older tab mounting after sign-in completed in the newer tab.
  const { renderToStaticMarkup } = require("react-dom/server");
  assert.match(renderToStaticMarkup(stalePage), /login\.sessionRequired/);
  for (const effect of effects) await effect();
  await assert.rejects(page(props), (error) => error.destination.href === "/affiliate/dashboard");
  assert.equal(state.calls.at(-1).headers.get("Authorization"), "Bearer synthetic-affiliate-secret");
  assert.equal(state.cookieWrites.length, 1);
  assert.equal(state.customerToken, "synthetic-customer-session");
});

test("client components and action results never expose the Affiliate token", () => {
  const clientFiles = [
    "affiliate-login-form.tsx",
    "change-password-form.tsx",
    "terms-consent-form.tsx",
  ];
  for (const file of clientFiles) {
    const source = readFileSync(path.join(root, "src/features/affiliate-panel/components", file), "utf8");
    assert.equal(source.includes("getAffiliateAccessToken"), false);
    assert.equal(source.includes("Authorization"), false);
    assert.equal(source.includes("localStorage"), false);
  }
  const types = readFileSync(path.join(root, "src/features/affiliate-panel/types/affiliate-panel.types.ts"), "utf8");
  assert.doesNotMatch(types, /token\s*:/);
});
