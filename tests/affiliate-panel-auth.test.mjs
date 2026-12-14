import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { createTranslator } from "next-intl";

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

  function responseFor(url, options) {
    const pathname = new URL(url).pathname;
    const response = state.responses.get(`${options.method} ${pathname}`) ?? state.responses.get(pathname);
    return typeof response === "function" ? response() : response ?? { status: 200, payload: meEnvelope() };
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
      FormData: overrides.FormData ?? FormData,
      Response,
      AbortSignal,
      DOMException,
      setTimeout,
      navigator: overrides.navigator,
      process: { env: { NODE_ENV: "test" } },
      fetch: async (url, options = {}) => {
        state.calls.push({ url: String(url), ...options });
        const { status, payload } = responseFor(String(url), options);
        return status === 204 ? new Response(null, { status }) : Response.json(payload, { status });
      },
      require: (specifier) => {
        if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
        if (specifier === "@phosphor-icons/react/dist/ssr/CircleNotch") return { CircleNotchIcon: () => null };
        if (specifier === "@phosphor-icons/react/dist/ssr/EyeSlash") return { EyeSlashIcon: () => null };
        if (specifier === "@/components/ui/icons") return { CheckIcon: () => null, EyeIcon: () => null };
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
          return { mainStoreCode: "SA", getStoreRoute: language => ({ country: "SA", language, prefix: "/sa-" + language }), routing: { locales: ["ar", "en"], defaultLocale: "ar" } };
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
  termsHarness.state.responses.set("/api/v1/affiliate/terms", { status: 200, payload: termsEnvelope() });
  termsHarness.state.responses.set("POST /api/v1/affiliate/terms", { status: 200, payload: stepEnvelope(null) });
  const termsResult = await termsHarness.load("src/features/affiliate-panel/actions/accept-affiliate-terms").acceptAffiliateTerms(
    { accepted: true, pageId: 9 },
    "ar",
  );
  assert.deepEqual(plain(termsResult), { ok: true, nextStep: null });
  assert.deepEqual(termsHarness.state.calls.map(({ url, method }) => [new URL(url).pathname, method]), [
    ["/api/v1/affiliate/me", "GET"],
    ["/api/v1/affiliate/terms", "GET"],
    ["/api/v1/affiliate/terms", "POST"],
  ]);
  assert.equal(termsHarness.state.calls[1].cache, "no-store");
  assert.equal(termsHarness.state.calls[2].body, undefined);
});

test("normal password change requires current password and matching confirmation before any API call", async () => {
  const { load, state } = harness();
  state.affiliateToken = "affiliate-only-token";
  const action = load("src/features/affiliate-panel/actions/update-affiliate-password").updateAffiliatePassword;
  const missing = await action({ password: "NewPass1", passwordConfirmation: "NewPass1" }, "en");
  assert.deepEqual(plain(missing), { ok: false, error: { code: "invalid-input", fields: ["currentPassword"] } });
  const mismatch = await action({ currentPassword: "Current1", password: "NewPass1", passwordConfirmation: "Different1" }, "en");
  assert.deepEqual(plain(mismatch), { ok: false, error: { code: "invalid-input", fields: ["passwordConfirmation"] } });
  assert.equal(state.calls.length, 0);
});

test("normal password change uses the confirmed three-field contract and retains the session", async () => {
  const { load, state } = harness();
  state.affiliateToken = "affiliate-only-token";
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope(null) });
  state.responses.set("/api/v1/affiliate/password", { status: 200, payload: stepEnvelope(null) });
  const result = await load("src/features/affiliate-panel/actions/update-affiliate-password").updateAffiliatePassword(
    { currentPassword: "Current1", password: "NewPass1", passwordConfirmation: "NewPass1", token: "ignored" }, "en",
  );
  assert.deepEqual(plain(result), { ok: true, nextStep: null });
  assert.deepEqual(state.calls.map(({ method }) => method), ["GET", "POST"]);
  assert.deepEqual(JSON.parse(state.calls[1].body), {
    current_password: "Current1", password: "NewPass1", password_confirmation: "NewPass1",
  });
  assert.equal(state.calls[1].headers.get("Authorization"), "Bearer affiliate-only-token");
  assert.equal(state.affiliateToken, "affiliate-only-token");
  assert.equal(state.cookieWrites.length, 0);
});

test("normal password rejection and onboarding state never claim success", async () => {
  for (const [status, expected] of [[422, "invalid-input"], [429, "rate-limited"], [503, "service-unavailable"]]) {
    const { load, state } = harness();
    state.affiliateToken = "affiliate-only-token";
    state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope(null) });
    state.responses.set("/api/v1/affiliate/password", { status, payload: { success: false, message: "Private backend detail" } });
    const result = await load("src/features/affiliate-panel/actions/update-affiliate-password").updateAffiliatePassword(
      { currentPassword: "Current1", password: "NewPass1", passwordConfirmation: "NewPass1" }, "ar",
    );
    assert.equal(result.ok, false);
    assert.equal(result.error.code, expected);
    assert.equal(JSON.stringify(result).includes("Private backend detail"), false);
    assert.equal(state.affiliateToken, "affiliate-only-token");
  }
  const { load, state } = harness();
  state.affiliateToken = "affiliate-only-token";
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("change_password") });
  const result = await load("src/features/affiliate-panel/actions/update-affiliate-password").updateAffiliatePassword(
    { currentPassword: "Current1", password: "NewPass1", passwordConfirmation: "NewPass1" }, "en",
  );
  assert.deepEqual(plain(result), { ok: true, nextStep: "change_password" });
  assert.equal(state.calls.length, 1);
});

test("normal password form includes current password and blocks duplicate submissions", async () => {
  const jobs = [], routes = [];
  let calls = 0;
  let resolveChange;
  const change = new Promise((resolve) => { resolveChange = resolve; });
  const { load } = harness({
    react: {
      useRef: (value) => ({ current: value }),
      useState: (() => { let index = 0; return (initial) => [index++ === 0 ? { currentPassword: "Current1", password: "NewPass1", passwordConfirmation: "NewPass1" } : initial, () => {}]; })(),
      useTransition: () => [false, (job) => jobs.push(job())],
    },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/field": { FieldFeedback: "feedback" },
    "@/components/ui/input": { InputField: "input" },
    "@/components/ui/password-input-field": { PasswordInputField: "input" },
    "@/features/affiliate-panel/actions/change-affiliate-password": { changeAffiliatePassword: async () => assert.fail("mandatory action must not run") },
    "@/features/affiliate-panel/actions/update-affiliate-password": { updateAffiliatePassword: async () => { calls++; return change; } },
    "@/i18n/navigation": { useRouter: () => ({ replace: (route) => routes.push(route) }) },
  });
  const { ChangePasswordForm } = load("src/features/affiliate-panel/components/change-password-form");
  const copy = { required: "Required", rules: "Rules", mismatch: "Mismatch", unavailable: "Unavailable", invalidInput: "Invalid", rateLimited: "Limited", success: "Saved" };
  const normal = ChangePasswordForm({ copy, locale: "en", mode: "normal" });
  assert.equal(normal.props.children.props.children[0].props.name, "currentPassword");
  normal.props.onSubmit({ preventDefault() {} });
  normal.props.onSubmit({ preventDefault() {} });
  assert.equal(calls, 1);
  resolveChange({ ok: true, nextStep: null });
  await Promise.all(jobs);
  assert.deepEqual(routes, []);
});

test("changed, missing and unavailable Affiliate Terms require review without a consent POST", async () => {
  for (const response of [
    { status: 200, payload: termsEnvelope({ ...termsEnvelope().data, page_id: 10 }) },
    { status: 200, payload: termsEnvelope(null) },
    { status: 200, payload: termsEnvelope({ ...termsEnvelope().data, content: "" }) },
    { status: 503, payload: { success: false, message: "Synthetic outage" } },
  ]) {
    const { load, state } = harness();
    state.affiliateToken = "affiliate-only-token";
    state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("accept_terms") });
    state.responses.set("/api/v1/affiliate/terms", response);
    const { acceptAffiliateTerms } = load("src/features/affiliate-panel/actions/accept-affiliate-terms");
    const result = await acceptAffiliateTerms({ accepted: true, pageId: 9 }, "en");
    assert.deepEqual(plain(result), { ok: false, error: { code: "terms-review-required" } });
    assert.deepEqual(state.calls.map(({ method }) => method), ["GET", "GET"]);
    assert.equal(state.cookieWrites.length, 0);
  }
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

for (const [label, response, outcome] of [
  ["documented success envelope", { status: 200, payload: { success: true, message: "Synthetic revoked", data: null } }, "logged-out"],
  ["unsuccessful 200", { status: 200, payload: { success: false, message: "Synthetic failure" } }, "local-logout"],
  ["HTTP failure", { status: 503, payload: { success: false, message: "Synthetic outage" } }, "local-logout"],
  ["malformed envelope", { status: 200, payload: { success: true } }, "local-logout"],
  ["undocumented 204", { status: 204 }, "local-logout"],
]) test(`logout handles ${label} and clears only the Affiliate cookie`, async () => {
  const { load, state } = harness();
  state.affiliateToken = "affiliate-only-token";
  state.responses.set("/api/v1/affiliate/auth/logout", response);
  const formData = new FormData();
  formData.set("locale", "en");
  await assert.rejects(
    () => load("src/features/affiliate-panel/actions/logout-affiliate").logoutAffiliate(formData),
    (error) => {
      assert.deepEqual(plain(error.destination), {
        href: {
          pathname: "/affiliate/login",
          query: { state: outcome },
        },
        locale: "en",
      });
      return true;
    },
  );
  assert.equal(state.calls[0].headers.get("Authorization"), "Bearer affiliate-only-token");
  assert.equal(state.calls[0].method, "POST");
  assert.equal(state.calls.length, 1);
  assert.equal(state.cookieWrites.length, 1);
  assert.equal(state.cookieWrites[0].name, "rafal_affiliate_access_token");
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

test("authenticated affiliate header exposes keyboard-native account actions", async () => {
  const { load } = harness({
    "next-intl/server": { getTranslations: async () => (key) => key },
    "@/components/shared/AppLogo": { __esModule: true, default: "logo" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/icons": { ChevronDownIcon: "chevron" },
    "@/i18n/navigation": { Link: "link" },
  });
  const tree = await load("src/features/affiliate-panel/components/affiliate-shell").AffiliateShell({
    affiliate: { name: "Synthetic Affiliate", banner: null }, locale: "en", children: "panel",
  });
  const find = (node, type) => {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap((child) => find(child, type));
    return [...(node.type === type ? [node] : []), ...find(node.props?.children, type)];
  };
  const menu = find(tree, "details")[0];
  assert.ok(menu);
  assert.match(find(menu, "summary")[0].props["aria-label"], /Synthetic Affiliate/);
  assert.equal(find(menu, "link")[0].props.href, "/affiliate/change-password");
  assert.equal(find(menu, "form")[0].props.action, load("src/features/affiliate-panel/actions/logout-affiliate").logoutAffiliate);
});

test("a delayed invalid-session login page leaves a newer Affiliate session intact", async () => {
  const effects = [];
  const { load, state } = harness({
    react: { cache: fn => fn, useEffect: (effect) => effects.push(effect) },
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

const panelRoute = "src/app/[locale]/(affiliate)/affiliate";
const syntheticCurrency = { code: "SAR", symbol: "SAR", decimals: 2 };
const syntheticDashboard = {
  country_code: "SA", currency: syntheticCurrency,
  period: { key: "this_month", from: "2026-11-01", to: "2026-11-30" },
  tiles: { orders_count: 8, sales: "9007199254740993.01", commission: "320.00" },
  balances: { pending: "45.00", available: "-60.00", total_paid: "40.00" },
  can_request_payout: false, min_payout: "100.00", status: "suspended", banner: "Synthetic banner",
};
const syntheticCode = {
  code: "SYNTH10", discount_percent: "10.50", message: "Use SYNTH10 & save #Rafal",
  active: true, inactive_reason: null,
};
const syntheticOrder = {
  currency: syntheticCurrency,
  date: "2026-11-20T10:15:00+03:00", order_number: "SYNTH-82", base: "450.00",
  commission: "45.00", status: "approved", status_label: "Synthetic approved",
  adjustment: "-9.00", adjustment_label: "Synthetic refund", customer: "PRIVATE-CUSTOMER",
};
const envelope = (data, meta) => ({ success: true, message: "Synthetic fixture", data, meta });
const pageMeta = { current_page: 2, last_page: 3, per_page: 20, total: 42 };
const pageProps = (query = {}, locale = "en") => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve(query),
});

function panelHarness(locale = "en", overrides = {}) {
  const messages = JSON.parse(readFileSync(path.join(root, `src/messages/${locale}/affiliate-panel.json`), "utf8"));
  const { jsx } = require("react/jsx-runtime");
  const h = harness({
    "next-intl": {
      hasLocale: (locales, value) => locales.includes(value),
      useTranslations: (namespace) => createTranslator({ locale, messages: { AffiliatePanel: messages }, namespace }),
      useLocale: () => locale,
    },
    "next-intl/server": { getTranslations: async (options) => createTranslator({
      locale, messages: { AffiliatePanel: messages }, namespace: typeof options === "string" ? options : options.namespace,
    }) },
    "@/i18n/navigation": {
      redirect: (destination) => { throw Object.assign(new Error("Synthetic redirect"), { destination }); },
      getPathname: ({ href }) => `/${locale}${href}`,
      useRouter: () => ({ refresh() {}, replace() {} }),
      Link: ({ href, children, rel, className, "aria-current": current }) => {
        const pathname = typeof href === "string" ? href : href.pathname;
        const query = new URLSearchParams(Object.entries(href.query ?? {}).filter(([, value]) => value !== undefined));
        return jsx("a", { rel, className, "aria-current": current, href: `/${locale}${pathname}${query.size ? `?${query}` : ""}`, children });
      },
    },
    "@/features/affiliate-panel/components/affiliate-shell": { AffiliateShell: ({ children }) => children },
    ...overrides,
  });
  h.state.affiliateToken = "synthetic-panel-token";
  return { ...h, messages };
}

async function renderPanelPage(element) {
  return require("react-dom/server").renderToStaticMarkup(await element.props.children.type(element.props.children.props));
}

for (const locale of ["ar", "en"]) test(`${locale}: rendered login and password forms use native POST only`, async () => {
  const { load, state, messages } = panelHarness(locale, {
    "@/components/shared/AppLogo": { __esModule: true, default: "span" },
  });
  const { renderToStaticMarkup } = require("react-dom/server");
  const login = load(`${panelRoute}/login/page`).default;
  const password = load(`${panelRoute}/change-password/page`).default;
  state.affiliateToken = null;
  const loginHtml = renderToStaticMarkup(await login(pageProps({}, locale)));
  state.affiliateToken = "synthetic-panel-token";
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("change_password") });
  const passwordHtml = renderToStaticMarkup(await password(pageProps({}, locale)));
  assert.doesNotMatch(passwordHtml, /name="currentPassword"/);
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope(null) });
  const normalHtml = renderToStaticMarkup(await password(pageProps({}, locale)));
  assert.match(normalHtml, /name="currentPassword"/);
  for (const html of [loginHtml, passwordHtml]) {
    assert.match(html, /<form\b[^>]*\bmethod="post"/);
    assert.match(html, /name="password"/);
    assert.match(html, /type="button"/);
    assert.ok(html.includes(messages.passwordVisibility.show));
    assert.doesNotMatch(html, /\bformMethod=/i);
  }
});

test("shared password fields start hidden and toggle independently without changing their values", () => {
  const slots = [];
  let cursor = 0;
  const { load } = harness({
    react: {
      forwardRef: (render) => ({ render }),
      useState: (initial) => {
        const index = cursor++;
        if (!(index in slots)) slots[index] = initial;
        return [slots[index], (next) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
      },
    },
    "@/components/ui/input": { InputField: "input-field" },
  });
  const { PasswordInputField } = load("src/components/ui/password-input-field");
  const render = () => {
    cursor = 0;
    return ["first", "second"].map((id) => PasswordInputField.render({
      id, label: id, value: `${id}-secret`, autoComplete: "new-password",
      showPasswordLabel: "Show password", hidePasswordLabel: "Hide password",
    }, null));
  };
  let [first, second] = render();
  assert.equal(first.props.type, "password");
  assert.equal(second.props.type, "password");
  assert.equal(first.props.endAdornment.props.type, "button");
  assert.equal(first.props.endAdornment.props["aria-label"], "Show password");
  first.props.endAdornment.props.onClick();
  [first, second] = render();
  assert.equal(first.props.type, "text");
  assert.equal(first.props.value, "first-secret");
  assert.equal(first.props.autoComplete, "new-password");
  assert.equal(first.props.endAdornment.props["aria-label"], "Hide password");
  assert.equal(second.props.type, "password");
  second.props.endAdornment.props.onClick();
  [first, second] = render();
  assert.equal(first.props.type, "text");
  assert.equal(second.props.type, "text");
});

test("stale Terms reset consent and block the old form until current Terms are opened", async () => {
  const states = [true];
  const jobs = [];
  let cursor = 0;
  let submissions = 0;
  const { load, messages } = panelHarness("en", {
    react: {
      ...require("react"),
      useState: (initial) => {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (value) => { states[index] = value; }];
      },
      useTransition: () => [false, (fn) => jobs.push(fn())],
    },
    "@/features/affiliate-panel/actions/accept-affiliate-terms": {
      acceptAffiliateTerms: async (input) => {
        submissions++;
        assert.deepEqual(plain(input), { accepted: true, pageId: 9 });
        return { ok: false, error: { code: "terms-review-required" } };
      },
    },
  });
  const { TermsConsentForm } = load("src/features/affiliate-panel/components/terms-consent-form");
  const render = () => {
    cursor = 0;
    return TermsConsentForm({ copy: messages.terms, locale: "en", pageId: 9 });
  };
  const event = { preventDefault() {} };
  render().props.onSubmit(event);
  await Promise.all(jobs);
  const stale = render();
  const html = require("react-dom/server").renderToStaticMarkup(stale);
  assert.match(html, /<fieldset disabled/);
  assert.match(html, /data-state="unchecked"/);
  assert.ok(html.includes(messages.terms.reviewRequired));
  assert.ok(html.includes(messages.terms.review));
  stale.props.onSubmit(event);
  assert.equal(submissions, 1);
});

test("dashboard periods send exact GET queries and preserve authoritative financial strings", async () => {
  const { load, state } = panelHarness();
  const { default: page } = load(`${panelRoute}/dashboard/page`);
  const custom = { period: "custom", from: "2024-02-29", to: "2024-02-29" };
  for (const query of [{}, { period: "this_month" }, { period: "last_7_days" }, { period: "last_30_days" }, custom]) {
    const period = query.period ?? "this_month";
    state.responses.set("/api/v1/affiliate/dashboard", { status: 200, payload: envelope({
      ...syntheticDashboard, period: { ...syntheticDashboard.period, ...query, key: period },
    }) });
    const result = await page(pageProps(query));
    const { data } = result.props.children.props;
    assert.equal(data.tiles.sales, syntheticDashboard.tiles.sales);
    assert.deepEqual(plain(data.balances), { pending: "45.00", available: "-60.00", totalPaid: "40.00" });
    assert.equal(data.canRequestPayout, false);
    assert.equal(result.props.banner, syntheticDashboard.banner);
    assert.equal(new URL(state.calls.at(-1).url).search, `?period=${period}${period === "custom" ? "&from=2024-02-29&to=2024-02-29" : ""}`);
    assert.equal(state.calls.at(-1).cache, "no-store");
  }
  const html = await renderPanelPage(await page(pageProps(custom)));
  assert.match(html, /9007199254740993\.01/);
  assert.match(html, /Overall balances/);
  assert.match(html, /Currently ineligible/);
  const { parseAffiliateDashboard } = load("src/features/affiliate-panel/api/parse-affiliate-panel-data");
  assert.throws(() => parseAffiliateDashboard(envelope({
    ...syntheticDashboard, balances: { ...syntheticDashboard.balances, pending: 45 },
  })), { name: "AffiliatePanelContractError" });
});

test("invalid, reversed, incomplete and repeated custom dates never reach dashboard API", async () => {
  const { load, state } = panelHarness();
  const { default: page } = load(`${panelRoute}/dashboard/page`);
  for (const query of [
    { period: "custom", from: "2026-02-29", to: "2026-03-01" },
    { period: "custom", from: "2026-11-02", to: "2026-11-01" },
    { period: "custom", from: "2026-11-01" },
    { period: "custom", from: ["2026-11-01", "2026-11-02"], to: "2026-11-03" },
    { period: "unknown" },
  ]) {
    const html = await renderPanelPage(await page(pageProps(query)));
    assert.match(html, /role="alert"/);
  }
  assert.ok(state.calls.every((call) => new URL(call.url).pathname === "/api/v1/affiliate/me"));
});

for (const locale of ["ar", "en"]) {
  test(`${locale}: code renders the exact backend message and only active codes offer sharing`, async () => {
    const { load, state, messages } = panelHarness(locale);
    const page = load(`${panelRoute}/code/page`).default;
    for (const active of [true, false]) {
      state.responses.set("/api/v1/affiliate/code", { status: 200, payload: envelope({
        ...syntheticCode, active, inactive_reason: active ? null : "Synthetic pause",
      }) });
      const html = await renderPanelPage(await page(pageProps({}, locale)));
      assert.ok(html.includes(messages.code.title));
      assert.ok(html.includes("Use SYNTH10 &amp; save #Rafal"));
      assert.equal(html.includes("https://wa.me/?text=Use%20SYNTH10%20%26%20save%20%23Rafal"), active);
      assert.equal(html.includes("https://x.com/intent/tweet?text="), active);
      assert.equal(html.includes("<button"), active);
      assert.equal(html.includes("Synthetic pause"), !active);
      assert.doesNotMatch(html, /synthetic-panel-token/);
    }
  });

  test(`${locale}: orders use backend pagination, show signed adjustments, exclude customer data and render responsive cards`, async () => {
    const { load, state, messages } = panelHarness(locale);
    const page = load(`${panelRoute}/orders/page`).default;
    state.responses.set("/api/v1/affiliate/orders", { status: 200, payload: envelope([syntheticOrder], pageMeta) });
    const html = await renderPanelPage(await page(pageProps({ page: "2", status: "approved" }, locale)));
    assert.equal(new URL(state.calls.at(-1).url).search, "?page=2&status=approved");
    assert.equal(state.calls.at(-1).cache, "no-store");
    assert.ok(html.includes(messages.orders.title));
    assert.match(html, /<li class="[^"]*rounded-lg/);
    assert.match(html, /md:grid-cols-2/);
    assert.match(html, /Synthetic approved/);
    assert.match(html, /Synthetic refund/);
    assert.ok(html.includes(load("src/lib/api/currency-dto").formatCurrencyAmount(locale, "-9.00", syntheticCurrency)));
    assert.match(html, /status=approved&amp;page=3/);
    assert.match(html, /rel="prev"/);
    assert.doesNotMatch(html, /PRIVATE-CUSTOMER|synthetic-panel-token/);
    for (const status of ["pending", "approved", "cancelled", undefined]) {
      state.responses.set("/api/v1/affiliate/orders", { status: 200, payload: envelope([], {
        ...pageMeta, current_page: 1, last_page: 1, total: 0,
      }) });
      const empty = await renderPanelPage(await page(pageProps({ status }, locale)));
      assert.ok(empty.includes(status ? messages.orders.emptyFiltered : messages.orders.empty));
      assert.equal(new URL(state.calls.at(-1).url).searchParams.get("status"), status ?? null);
      assert.doesNotMatch(empty, /rel="next"/);
    }
  });
}

test("clipboard actions write the original code and message and announce failures", async () => {
  const copied = [];
  const feedback = [];
  const { load } = harness({
    navigator: { clipboard: { writeText: async (value) => {
      if (value === "") throw new Error("Synthetic clipboard failure");
      copied.push(value);
    } } },
    react: { ...require("react"), useState: (initial) => [initial, (value) => feedback.push(value)] },
    "next-intl": { useTranslations: () => (key) => key },
  });
  const { AffiliateCodeActions } = load("src/features/affiliate-panel/components/affiliate-code-actions");
  const buttons = (props) => AffiliateCodeActions(props).props.children[0].props.children;
  for (const button of buttons(syntheticCode)) {
    button.props.onClick();
    await new Promise(setImmediate);
  }
  buttons({ ...syntheticCode, code: "" })[0].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(copied, [syntheticCode.code, syntheticCode.message]);
  for (const key of ["codeCopied", "messageCopied", "copyFailed"]) assert.ok(feedback.includes(key));
});

test("each panel route gates unauthenticated and onboarding sessions before reading data", async () => {
  for (const route of ["dashboard", "code", "orders"]) {
    const { load, state } = panelHarness();
    const page = load(`${panelRoute}/${route}/page`).default;
    state.affiliateToken = null;
    await assert.rejects(page(pageProps()), (error) => error.destination.href.pathname === "/affiliate/login");
    assert.equal(state.calls.length, 0);
    state.affiliateToken = "synthetic-panel-token";
    state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("change_password") });
    await assert.rejects(page(pageProps()), (error) => error.destination.href === "/affiliate/change-password");
    assert.equal(state.calls.length, 1);
  }
});

test("panel 401 opens sign-in, 403 redirects only for recognized onboarding steps", async () => {
  const { load, state } = panelHarness("en", {
    "@/components/shared/AppLogo": { __esModule: true, default: "span" },
    "@/components/shell/auth/AuthCard": { AuthCard: "section" },
    "@/features/affiliate-panel/components/affiliate-login-form": { AffiliateLoginForm: () => null },
  });
  const page = load(`${panelRoute}/code/page`).default;
  const login = load(`${panelRoute}/login/page`).default;
  const respond = (status, next_step) => state.responses.set("/api/v1/affiliate/code", {
    status, payload: { success: false, message: "INTERNAL-ERROR", errors: { next_step } },
  });
  respond(401);
  await assert.rejects(page(pageProps()), (error) => error.destination.href.query.state === "panel-session-rejected");
  const loginHtml = require("react-dom/server").renderToStaticMarkup(await login(pageProps({ state: "panel-session-rejected" })));
  assert.match(loginHtml, /Affiliate sign in/);
  for (const [step, destination] of [["accept_terms", "/affiliate/terms"], ["change_password", "/affiliate/change-password"]]) {
    respond(403, step);
    await assert.rejects(page(pageProps()), (error) => error.destination.href === destination);
  }
  for (const step of [null, "unexpected"]) {
    respond(403, step);
    const html = await renderPanelPage(await page(pageProps()));
    assert.match(html, /role="alert"/);
    assert.doesNotMatch(html, /INTERNAL-ERROR/);
  }
  assert.equal(state.cookieWrites.length, 0);
  assert.equal(state.customerToken, "synthetic-customer-session");
});

// Synthetic payout fixtures based on guide section 3.5.
const payoutsPath = "/api/v1/affiliate/payouts";
const syntheticIban = "SA" + "0".repeat(22);
const payoutInput = {
  amount: "100.5", beneficiary_name: "Synthetic Beneficiary", iban: syntheticIban, save_bank_details: true,
};
const payoutRow = (status, id = 8) => ({
  id, currency: syntheticCurrency, amount: "100.50", status, status_label: `Synthetic ${status}`,
  beneficiary_name: "Synthetic Beneficiary", iban_masked: "•••• 0000", iban: syntheticIban,
  transfer_reference: status === "paid" ? "SYNTH-REF" : null,
  transferred_at: status === "paid" ? "2026-11-22T12:00:00+03:00" : null,
  rejection_reason: status === "rejected" ? `Synthetic reason ${syntheticIban}` : null,
  created_at: "2026-11-21T12:00:00+03:00",
});
const payoutsFixture = (patch = {}) => envelope({
  country_code: "SA", currency: syntheticCurrency, available_balance: "250.00", min_payout: "100.00", can_request_payout: true,
  bank_details: { beneficiary_name: "Synthetic Beneficiary", iban_masked: "•••• 0000", iban: syntheticIban },
  payouts: [], ...patch,
});

function payoutHarness(locale = "en") {
  const h = panelHarness(locale);
  h.state.responses.set(payoutsPath, { status: 200, payload: payoutsFixture() });
  h.state.responses.set(`POST ${payoutsPath}`, { status: 201, payload: envelope(payoutRow("pending")) });
  return { ...h, actions: h.load("src/features/affiliate-panel/actions/affiliate-payouts") };
}

test("payout contracts preserve signed precision, allowlist masked bank fields and reject unmasked IBAN", () => {
  const { load } = payoutHarness();
  const { parseAffiliatePayouts } = load("src/features/affiliate-panel/api/parse-affiliate-payouts");
  const data = parseAffiliatePayouts(payoutsFixture({
    available_balance: "-9007199254740993.01", payout_secret: "private",
    payouts: [payoutRow("pending"), payoutRow("paid", 9), payoutRow("rejected", 10)],
  }));
  assert.equal(data.availableBalance, "-9007199254740993.01");
  assert.equal(data.canRequestPayout, true);
  assert.equal(data.bankDetails.ibanMasked, "•••• 0000");
  assert.equal(data.payouts.map(({ status }) => status).join(","), "pending,paid,rejected");
  assert.doesNotMatch(JSON.stringify(data), new RegExp(`${syntheticIban}|payout_secret`));
  assert.equal(parseAffiliatePayouts(payoutsFixture({ bank_details: null })).bankDetails, null);
  assert.throws(() => parseAffiliatePayouts(payoutsFixture({
    bank_details: { beneficiary_name: "Synthetic", iban_masked: syntheticIban },
  })), { name: "AffiliatePanelContractError" });
});

test("payout validation compares exact minor units and checks beneficiary and Saudi IBAN", () => {
  const { load } = payoutHarness();
  const { validateAffiliatePayout } = load("src/features/affiliate-panel/utils/affiliate-payout-validation");
  const minimum = "9007199254740993.01", available = "9007199254740993.02";
  for (const [amount, reason] of [
    ["9007199254740993.00", "minimum"], ["9007199254740993.03", "available"],
    ["0.00", "invalid"], ["1e3", "invalid"], ["100.001", "invalid"],
    [minimum, undefined], [available, undefined],
  ]) {
    assert.equal(validateAffiliatePayout({ ...payoutInput, amount }, minimum, available).amount, reason);
  }
  for (const iban of ["SA123", "XX-with-punctuation", "GB" + "0".repeat(33)]) {
    assert.equal(validateAffiliatePayout({ ...payoutInput, iban }, "100.00", "250.00").iban, "invalid");
  }
  for (const beneficiary_name of ["AB", "A".repeat(101)]) {
    assert.equal(validateAffiliatePayout({ ...payoutInput, beneficiary_name }, "100.00", "250.00").beneficiary_name, "invalid");
  }
});

test("an authenticated payout POST sends only the approved fields and confirms only HTTP 201 pending", async () => {
  const { state, actions } = payoutHarness();
  const result = await actions.requestAffiliatePayout({ ...payoutInput, ignored: "private" }, "en", account.id);
  assert.deepEqual(plain(result), { kind: "created" });
  assert.deepEqual(state.calls.map(({ method }) => method), ["GET", "GET", "POST"]);
  assert.ok(state.calls.every(({ cache }) => cache === "no-store"));
  const post = state.calls.at(-1);
  assert.equal(new URL(post.url).search, "");
  assert.deepEqual(JSON.parse(post.body), { ...payoutInput, amount: "100.50" });
  assert.equal(post.headers.get("Authorization"), "Bearer synthetic-panel-token");
  assert.equal(state.customerToken, "synthetic-customer-session");
  assert.equal(state.cookieWrites.length, 0);
});

test("authorization, onboarding, pending requests and eligibility prevent payout POST", async () => {
  for (const [patch, expected] of [
    [{ available_balance: "-0.01" }, "negative"],
    [{ can_request_payout: false }, "ineligible"],
    [{ payouts: [payoutRow("pending")] }, "pending"],
  ]) {
    const { state, actions } = payoutHarness();
    state.responses.set(payoutsPath, { status: 200, payload: payoutsFixture(patch) });
    assert.equal((await actions.requestAffiliatePayout(payoutInput, "ar", account.id)).kind, expected);
    assert.ok(state.calls.every(({ method }) => method === "GET"));
  }
  const { state, actions } = payoutHarness();
  state.affiliateToken = null;
  assert.equal((await actions.requestAffiliatePayout(payoutInput, "en", account.id)).kind, "signIn");
  assert.equal(state.calls.length, 0);
  state.affiliateToken = "synthetic-panel-token";
  assert.equal((await actions.requestAffiliatePayout(payoutInput, "en", 99)).kind, "accountChanged");
  state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope("accept_terms") });
  assert.deepEqual(plain(await actions.requestAffiliatePayout(payoutInput, "en", account.id)), { kind: "onboarding", nextStep: "accept_terms" });
  assert.ok(state.calls.every(({ method }) => method === "GET"));
});

test("mutation 401, onboarding 403, 409 and 422 produce safe distinct outcomes", async () => {
  for (const [status, errors, expected] of [
    [401, {}, { kind: "signIn" }],
    [403, { next_step: "change_password" }, { kind: "onboarding", nextStep: "change_password" }],
    [403, {}, { kind: "restricted" }],
    [409, {}, { kind: "conflict" }],
    [422, { iban: [syntheticIban], beneficiary_name: ["private"], debug: ["private"] }, { kind: "validation", fields: { iban: "invalid", beneficiary_name: "invalid" } }],
  ]) {
    const { state, actions } = payoutHarness();
    state.responses.set(`POST ${payoutsPath}`, { status, payload: { success: false, message: syntheticIban, errors } });
    assert.deepEqual(plain(await actions.requestAffiliatePayout(payoutInput, "en", account.id)), expected);
    assert.equal(state.calls.filter(({ method }) => method === "POST").length, 1);
    assert.equal(state.cookieWrites.length, 0);
  }
  const { state, actions } = payoutHarness();
  state.responses.set(`POST ${payoutsPath}`, () => {
    state.responses.set(payoutsPath, { status: 200, payload: payoutsFixture({ payouts: [payoutRow("pending")] }) });
    return { status: 422, payload: { success: false, message: "Synthetic pending conflict" } };
  });
  assert.equal((await actions.requestAffiliatePayout(payoutInput, "en", account.id)).kind, "pending");
});

test("uncertain payout results never replay POST and reconcile against fresh history", async () => {
  for (const response of [
    () => { throw new Error("Synthetic network loss"); },
    { status: 503, payload: { success: false } },
    { status: 200, payload: envelope(payoutRow("pending")) },
    { status: 201, payload: envelope(payoutRow("paid")) },
  ]) {
    const { state, actions } = payoutHarness();
    state.responses.set(`POST ${payoutsPath}`, response);
    const unknown = await actions.requestAffiliatePayout(payoutInput, "en", account.id);
    assert.deepEqual(plain(unknown), { kind: "uncertain", knownIds: [] });
    assert.equal((await actions.reconcileAffiliatePayout("en", account.id, unknown.knownIds)).kind, "reviewed");
    state.responses.set(payoutsPath, { status: 200, payload: payoutsFixture({ payouts: [payoutRow("paid")] }) });
    assert.equal((await actions.reconcileAffiliatePayout("en", account.id, unknown.knownIds)).kind, "historyChanged");
    state.responses.set(payoutsPath, { status: 200, payload: payoutsFixture({ payouts: [payoutRow("pending")] }) });
    assert.equal((await actions.reconcileAffiliatePayout("en", account.id, unknown.knownIds)).kind, "pending");
    assert.equal(state.calls.filter(({ method }) => method === "POST").length, 1);
  }
});

for (const locale of ["ar", "en"]) {
  test(`${locale}: payout page renders empty and historical states with a blank full IBAN field`, async () => {
    const { state, load, messages } = payoutHarness(locale);
    const page = load(`${panelRoute}/payouts/page`).default;
    const empty = await renderPanelPage(await page(pageProps({}, locale)));
    assert.ok(empty.includes(messages.payouts.empty));
    assert.match(empty, /name="amount"[^>]*value="250\.00"/);
    assert.match(empty, /id="payout-iban"[^>]*>/);
    const rows = [payoutRow("pending"), payoutRow("paid", 9), payoutRow("rejected", 10)];
    state.responses.set(payoutsPath, { status: 200, payload: payoutsFixture({ payouts: rows }) });
    state.responses.set("/api/v1/affiliate/me", { status: 200, payload: meEnvelope(null, { status: "suspended", programme_enabled: false }) });
    const html = await renderPanelPage(await page(pageProps({}, locale)));
    assert.match(html, /<fieldset disabled/);
    for (const row of rows) assert.ok(html.includes(row.status_label));
    assert.match(html, /SYNTH-REF/);
    assert.match(html, /Synthetic reason/);
    assert.match(html, /•••• 0000/);
    assert.doesNotMatch(html, new RegExp(`${syntheticIban}|synthetic-panel-token`));
  });
}

test("payout form synchronously blocks a second submit and refreshes after confirmation", async () => {
  let posts = 0, refreshes = 0, complete;
  const deferred = new Promise((resolve) => { complete = resolve; });
  const fields = new Map(Object.entries(payoutInput));
  const iban = { value: syntheticIban };
  const { load } = panelHarness("en", {
    react: { ...require("react"), useRef: (value) => ({ current: value === null ? iban : value }), useState: (value) => [value, () => {}] },
    FormData: class { get(key) { return fields.get(key); } },
    "@/i18n/navigation": { useRouter: () => ({ refresh: () => { refreshes++; } }) },
    "../actions/affiliate-payouts": {
      requestAffiliatePayout: async () => { posts++; return deferred; },
    },
  });
  const { AffiliatePayoutForm } = load("src/features/affiliate-panel/components/affiliate-payout-form");
  const tree = AffiliatePayoutForm({ affiliateId: account.id, available: "250.00", minimum: "100.00", beneficiary: "", knownIds: [], eligible: true });
  const form = tree.props.children.find((child) => child?.type === "form");
  const event = { preventDefault() {}, currentTarget: {} };
  const first = form.props.onSubmit(event);
  await form.props.onSubmit(event);
  assert.equal(posts, 1);
  assert.equal(iban.value, "");
  complete({ kind: "created" });
  await first;
  assert.equal(refreshes, 1);
});

test("an inconclusive payout read-back preserves the lock across refreshed props and reports a pending payout", async () => {
  const states = [];
  const refs = [];
  let stateIndex = 0, refIndex = 0, posts = 0, reviews = 0, refreshes = 0;
  const controls = new Map(Object.entries(payoutInput));
  const iban = { value: syntheticIban };
  const { load } = panelHarness("en", {
    react: {
      ...require("react"),
      useRef: (initial) => {
        const index = refIndex++;
        return refs[index] ??= { current: initial === null ? iban : initial };
      },
      useState: (initial) => {
        const index = stateIndex++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (value) => { states[index] = value; }];
      },
    },
    FormData: class { get(key) { return controls.get(key); } },
    "@/i18n/navigation": { useRouter: () => ({ refresh: () => { refreshes++; } }) },
    "../actions/affiliate-payouts": {
      requestAffiliatePayout: async () => { posts++; throw new Error("Synthetic lost action response"); },
      reconcileAffiliatePayout: async (_locale, _id, ids) => {
        assert.deepEqual(ids, [8]);
        reviews++;
        return { kind: reviews === 1 ? "reviewed" : "pending" };
      },
    },
  });
  const { AffiliatePayoutForm } = load("src/features/affiliate-panel/components/affiliate-payout-form");
  const render = () => {
    stateIndex = refIndex = 0;
    return AffiliatePayoutForm({ affiliateId: account.id, available: "250.00", minimum: "100.00", beneficiary: "", knownIds: refreshes ? [8, 9] : [8], eligible: true }).props.children;
  };
  const event = { preventDefault() {}, currentTarget: {} };
  const submit = () => render().find((element) => element?.type === "form").props.onSubmit(event);
  await submit();
  iban.value = syntheticIban;
  await submit();
  assert.equal(posts, 1);
  async function review() {
    const button = render().find((element) => element?.props.children === "Check latest payout history");
    button.props.onClick();
    await new Promise(setImmediate);
  }
  await review();
  assert.equal(reviews, 1);
  assert.equal(refreshes, 1);
  await submit();
  assert.equal(posts, 1);
  const { messages } = panelHarness("en");
  assert.ok(render().some((element) => element?.props.children === messages.payouts.feedback.reviewed));
  await review();
  assert.equal(reviews, 2);
  assert.ok(render().some((element) => element?.props.children === messages.payouts.feedback.pending));
  await submit();
  assert.equal(posts, 1);
});

test("payout history keeps the same account form mounted during a failed route refresh", async () => {
  const { load } = panelHarness("en");
  const { AffiliatePayoutHistory } = load("src/features/affiliate-panel/components/affiliate-payout-history");
  const { parseAffiliatePayouts } = load("src/features/affiliate-panel/api/parse-affiliate-payouts");
  const data = parseAffiliatePayouts(payoutsFixture());
  const props = { locale: "en", affiliateId: account.id };
  const snapshots = [
    await AffiliatePayoutHistory({ ...props, data }),
    await AffiliatePayoutHistory({ ...props, error: "unavailable" }),
    await AffiliatePayoutHistory({ ...props, data }),
  ];
  const formIndex = snapshots[0].props.children.findIndex((element) => element?.type.name === "AffiliatePayoutForm");
  assert.notEqual(formIndex, -1);
  const forms = snapshots.map((snapshot) => snapshot.props.children[formIndex]);
  assert.ok(forms.every((form) => form.type === forms[0].type && form.key === String(account.id)));
  assert.equal(forms[1].props.eligible, false);
});

test("client components and action results never expose the Affiliate token", () => {
  const clientFiles = [
    "affiliate-login-form.tsx",
    "change-password-form.tsx",
    "terms-consent-form.tsx",
    "affiliate-code-actions.tsx",
    "affiliate-payout-form.tsx",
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
