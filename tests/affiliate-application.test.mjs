import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator } from "next-intl";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = process.cwd();
const spinner = await import("@phosphor-icons/react/dist/ssr/CircleNotch");
function loader(overrides = {}, globals = {}) {
  const modules = new Map();
  function load(relative) {
    const base = path.resolve(root, relative);
    const file = [base + ".ts", base + ".tsx", base + "/index.ts"].find(existsSync);
    assert.ok(file, relative);
    if (modules.has(file)) return modules.get(file).exports;
    const mod = { exports: {} }; modules.set(file, mod);
    const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } });
    vm.runInNewContext(outputText, { module: mod, exports: mod.exports, ...globals, require: key => {
      if (key in overrides) return overrides[key];
      if (key === "server-only") return {};
      if (key === "@phosphor-icons/react/dist/ssr/CircleNotch") return spinner;
      if (key.startsWith("@/")) return load("src/" + key.slice(2));
      if (key.startsWith(".")) return load(path.resolve(path.dirname(file), key));
      return require(key);
    } }, { filename: file });
    return mod.exports;
  }
  return load;
}
const plain = value => JSON.parse(JSON.stringify(value));
// Synthetic contract fixtures, never captured customer/API data.
const valid = { email: "customer@example.test", platform: "instagram", account_handle: "@customer", followers_range: "lt_1k", other_accounts: [], terms_accepted: true };
const programme = { accepting: true, showJoinLink: true, isAffiliate: false, discountPercent: 10, termsPage: { id: 42, slug: "selected", title: "Selected terms" }, myApplication: null };
const application = status => ({ id: 7, status, rejectionReason: status === "rejected" ? "Provided reason" : null, createdAt: "2026-12-01T16:27:54+03:00" });
const profile = { name: "Synthetic Customer", phone: "+966501234567", email: valid.email };
const { validateAffiliateApplication: validate } = loader()("src/features/affiliate-program/utils/validate-affiliate-application");

test("allowlisted payload trims values and strips profile identity and private fields", () => {
  assert.deepEqual(plain(validate({ ...valid, email: " Customer@Example.Test ", name: "forged", phone: "forged", commission: 50 }).input), valid);
  assert.equal(validate({ ...valid, promotion_plan: "x".repeat(500), suggested_code: "CODE10", other_accounts: ["x", "y", "z"] }).ok, true);
});
test("required consent, enum values and field limits are enforced", () => {
  for (const [field, values] of Object.entries({ email: [null, "bad"], platform: ["unknown"], account_handle: ["a", "a".repeat(201)], followers_range: ["unknown"], other_accounts: [[1], ["a", "b", "c", "d"], ["x".repeat(201)]], promotion_plan: [null, "x".repeat(501)], suggested_code: ["abc", "CODE-10", "كود10", "x".repeat(21)], terms_accepted: [false, "true", undefined] })) {
    for (const value of values) { const result = validate({ ...valid, [field]: value }); assert.equal(result.ok, false, field); assert.ok(result.fields.includes(field)); }
  }
});

function actionHarness() {
  const state = { token: "synthetic", user: { profileComplete: true }, terms: {}, programme, gets: 0, posts: [], invalidations: [], failure: null, recoveryFailure: false };
  const load = loader({
    "next/cache": { revalidatePath: value => state.invalidations.push(value) },
    "@/features/auth/server/auth-session": { getAccessToken: async () => state.token },
    "@/features/auth/server/auth-boundary": { getCurrentUser: async () => state.user },
    "../server/affiliate-terms": { getAffiliateTerms: async () => state.terms },
    "../api/affiliate-program-api.server": {
      getAffiliateProgramFromApi: async () => { state.gets++; if (state.gets > 1 && state.recoveryFailure) throw Error("offline"); return state.gets > 1 ? (state.recovered ?? state.programme) : state.programme; },
      submitAffiliateApplication: async (...args) => { state.posts.push(args); if (state.failure) throw state.failure; return { programme: { ...programme, myApplication: application("pending") }, message: "Application received" }; },
    },
  });
  const { ApiError } = load("src/lib/api/api-error");
  const action = load("src/features/affiliate-program/actions/apply-to-programme").applyToProgramme;
  return { state, ApiError, apply: (value, locale, terms = programme.termsPage) => action(value, locale, terms) };
}
test("success submits once with server identity and invalidates the Join route", async () => {
  const { state, apply } = actionHarness();
  const result = await apply({ ...valid, name: "forged" }, "ar");
  assert.equal(result.kind, "success"); assert.equal(result.message, "Application received"); assert.equal(result.programme.myApplication.status, "pending");
  assert.deepEqual(plain(state.posts), [["ar", "synthetic", valid]]); assert.deepEqual(state.invalidations, ["/ar/affiliate-program"]);
});
test("guest, expired session, closed, existing application and missing terms never POST", async () => {
  for (const [patch, kind] of [[{ token: null }, "unauthorized"], [{ user: null }, "unauthorized"], [{ programme: { ...programme, accepting: false } }, "closed"], [{ programme: { ...programme, myApplication: application("pending") } }, "conflict"], [{ terms: null }, "termsUnavailable"]]) {
    const { state, apply } = actionHarness(); Object.assign(state, patch); assert.equal((await apply(valid, "en")).kind, kind); assert.equal(state.posts.length, 0);
  }
  const { state, apply } = actionHarness(); assert.equal((await apply({ ...valid, terms_accepted: false }, "en")).kind, "validation"); assert.equal(state.posts.length, 0);
});
test("rejected applications can be submitted again after fresh server checks", async () => {
  const { state, apply } = actionHarness(); state.programme = { ...programme, myApplication: application("rejected") };
  assert.equal((await apply(valid, "en")).kind, "success"); assert.equal(state.posts.length, 1);
});

test("changed selected terms require renewed reading and consent", async () => {
  const { state, apply } = actionHarness();
  assert.equal((await apply(valid, "en", { id: 9, slug: "old-terms" })).kind, "termsUnavailable");
  assert.equal(state.posts.length, 0);
});

test("terms use the backend-selected slug and fail safely on missing, mismatched or empty CMS content", async () => {
  let page = { id: 42, hasMeaningfulContent: true }; const requests = [];
  const load = loader({ "@/features/static-pages/api/get-static-page": { getStaticPageBySlugForRequest: async (...args) => { requests.push(args); if (page instanceof Error) throw page; return page; } } });
  const { getAffiliateTerms } = load("src/features/affiliate-program/server/affiliate-terms");
  assert.equal(await getAffiliateTerms(programme, "ar"), page);
  assert.deepEqual(requests, [["selected", "ar"]]);
  for (page of [null, { id: 9, hasMeaningfulContent: true }, { id: 42, hasMeaningfulContent: false }, Error("offline")]) assert.equal(await getAffiliateTerms(programme, "en"), null);
  assert.equal(await getAffiliateTerms({ ...programme, termsPage: null }, "en"), null);
});

test("Footer link follows only showJoinLink; failures preserve existing navigation", async () => {
  let value = programme;
  const load = loader({
    "next-intl/server": { getLocale: async () => "en", getTranslations: async () => key => key === "footerLabel" ? "Become an Affiliate" : "Join page title" },
    "../server/affiliate-program-boundary": { getAffiliateProgram: async () => { if (value instanceof Error) throw value; return { programme: value }; } },
    "@/components/shell/storefront/footer/footer-links/FooterLinksColumn": { __esModule: true, default: () => null },
  });
  const { AffiliateFooterLinks } = load("src/features/affiliate-program/components/affiliate-footer-links");
  const links = [{ href: "/contact", label: "Contact" }];
  for (const showJoinLink of [true, false]) {
    value = { ...programme, showJoinLink, myApplication: application("pending") };
    const result = await AffiliateFooterLinks({ title: "Quick links", links });
    assert.equal(result.props.links.some(link => link.href === "/affiliate-program"), showJoinLink);
    if (showJoinLink) assert.equal(result.props.links.at(-1).label, "Become an Affiliate");
  }
  value = Error("offline"); assert.deepEqual((await AffiliateFooterLinks({ title: "Quick links", links })).props.links, links);
});
test("422 exposes only safe allowlisted field messages", async () => {
  const { state, ApiError, apply } = actionHarness();
  state.failure = new ApiError({ status: 422, message: "private backend detail", details: { email: ["Use another email"], user_id: ["private"], promotion_plan: ["SQLSTATE internal error"] } });
  const result = await apply(valid, "en"); assert.equal(result.kind, "validation"); assert.deepEqual(plain(result.fieldErrors), { email: "Use another email" }); assert.equal(state.posts.length, 1);
});
for (const [status, kind] of [[401, "unauthorized"], [403, "closed"], [409, "conflict"], [429, "rateLimited"]]) {
  test(`${status} has distinct feedback and never replays POST`, async () => {
    const { state, ApiError, apply } = actionHarness(); state.failure = new ApiError({ status, message: "private" }); state.recovered = { ...programme, myApplication: application("pending") };
    const result = await apply(valid, "en"); assert.equal(result.kind, kind); assert.equal(state.posts.length, 1);
    if (status === 409 || status === 403) { assert.equal(state.gets, 2); assert.equal(result.programme.myApplication.status, "pending"); }
  });
}
test("uncertain outcome reconciles with GET; failed recovery keeps submission locked", async () => {
  for (const recoveryFailure of [true, false]) {
    const { state, apply } = actionHarness(); state.failure = Error("timeout"); state.recoveryFailure = recoveryFailure;
    state.recovered = { ...programme, myApplication: application("pending") };
    const result = await apply(valid, "en"); assert.equal(result.kind, recoveryFailure ? "uncertain" : "reconciled"); assert.equal(state.gets, 2); assert.equal(state.posts.length, 1);
  }
});

test("an empty recovery GET is still an uncertain submission snapshot, never a POST retry", async () => {
  const { state, apply } = actionHarness();
  state.failure = Error("lost response");
  state.recovered = programme;
  const result = await apply(valid, "en");
  assert.equal(result.kind, "reconciled");
  assert.equal(result.programme.myApplication, null);
  assert.equal(state.gets, 2);
  assert.equal(state.posts.length, 1);
});

function uiLoader(locale, overrides = {}, globals = {}) {
  const messages = { AffiliateProgram: JSON.parse(readFileSync(`src/messages/${locale}/affiliate-program.json`, "utf8")) };
  return loader({
    "next-intl": { useTranslations: namespace => createTranslator({ locale, messages, namespace }), useLocale: () => locale, useFormatter: () => ({ dateTime: date => date.toISOString().slice(0, 10) }) },
    "@/i18n/navigation": { Link: ({ children, ...props }) => React.createElement("a", props, children) },
    "../actions/apply-to-programme": { applyToProgramme: async () => ({ kind: "success" }) }, ...overrides,
  }, globals);
}
for (const locale of ["ar", "en"]) test(`${locale} guest, eligible, pending, rejected, approved, closed and missing terms render safely`, () => {
  const View = uiLoader(locale)("src/features/affiliate-program/components/programme-experience").ProgrammeExperience;
  const render = (patch = {}, customer = profile, termsReady = true) => renderToStaticMarkup(React.createElement(View, { programme: { ...programme, ...patch }, profile: customer, termsReady }));
  assert.match(render({}, null), /login\?returnTo=/); assert.doesNotMatch(render({}, null), /<form/);
  const eligible = render();
  assert.match(eligible, /<form\b[^>]*\bmethod="post"/);
  assert.doesNotMatch(eligible, /\bformMethod=/i);
  assert.match(eligible, /readOnly/); assert.match(eligible, /data-state="unchecked"/); assert.match(eligible, /href="#affiliate-terms"/);
  for (const status of ["pending", "rejected", "approved"]) { const html = render({ myApplication: application(status) }); assert.doesNotMatch(html, /<form/); if (status !== "approved") assert.match(html, /2026-12-01/); if (status === "rejected") assert.match(html, /Provided reason/); }
  assert.doesNotMatch(render({ isAffiliate: true }), /<form/); assert.doesNotMatch(render({ accepting: false, myApplication: application("pending") }), /<form/);
  assert.doesNotMatch(render({}, profile, false), /<form/);
});

test("synchronous in-flight guard prevents double submission before React rerenders", async () => {
  let calls = 0; let finish; let cursor = 0;
  const hooks = [null, false, true, {}];
  const jobs = [];
  const load = uiLoader("en", {
    react: { ...React, useState: initial => [hooks[cursor++] ?? initial, () => {}], useRef: value => ({ current: value }), useTransition: () => [false, fn => jobs.push(fn())] },
    "../actions/apply-to-programme": { applyToProgramme: () => { calls++; return new Promise(resolve => { finish = resolve; }); } },
  }, { FormData: class { constructor() {} *[Symbol.iterator]() { yield* Object.entries(valid).filter(([key]) => key !== "other_accounts"); } getAll() { return []; } }, requestAnimationFrame: fn => fn() });
  const View = load("src/features/affiliate-program/components/programme-experience").ProgrammeExperience;
  const tree = View({ programme, profile, termsReady: true });
  const find = node => { if (!node || typeof node !== "object") return null; if (node.type === "form") return node; return React.Children.toArray(node.props?.children).map(find).find(Boolean); };
  const form = find(tree); assert.ok(form);
  form.props.onSubmit({ preventDefault() {}, currentTarget: {} }); form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
  assert.equal(calls, 1); finish({ kind: "success" }); await Promise.all(jobs);
});

for (const locale of ["ar", "en"]) {
  for (const result of [
    { kind: "rateLimited" },
    { kind: "uncertain" },
    { kind: "reconciled", programme },
    { kind: "reconciled", programme: { ...programme, myApplication: application("pending") } },
  ]) test(`${locale} ${result.kind} ${result.programme?.myApplication?.status ?? "no application"} requires intentional refresh`, () => {
    let cursor = 0; let reloads = 0; let posts = 0;
    const hooks = [result, false, true, {}];
    const load = uiLoader(locale, {
      react: { ...React, useState: initial => [hooks[cursor++] ?? initial, () => {}], useRef: value => ({ current: value }), useTransition: () => [false, fn => fn()] },
      "../actions/apply-to-programme": { applyToProgramme: async () => { posts++; } },
    }, { window: { location: { reload: () => { reloads++; } } } });
    const View = load("src/features/affiliate-program/components/programme-experience").ProgrammeExperience;
    const tree = View({ programme, profile, termsReady: true });
    const html = renderToStaticMarkup(tree);
    const copy = JSON.parse(readFileSync(`src/messages/${locale}/affiliate-program.json`, "utf8"));
    assert.doesNotMatch(html, /<form/);
    assert.ok(html.includes(copy.feedback[result.kind]));
    if (result.programme?.myApplication) assert.ok(html.includes(copy.pending));
    assert.equal(posts, 0); assert.equal(reloads, 0);
    const findRefresh = node => {
      if (!node || typeof node !== "object") return null;
      if (node.props?.children === copy.refresh) return node;
      return React.Children.toArray(node.props?.children).map(findRefresh).find(Boolean);
    };
    const refresh = findRefresh(tree); assert.ok(refresh);
    refresh.props.onClick();
    assert.equal(reloads, 1); assert.equal(posts, 0);
  });
}

test("Footer copy is separate from page titles and Arabic uses the approved brand spelling", () => {
  for (const [locale, label] of [["ar", "انضم كمسوق"], ["en", "Become an Affiliate"]]) {
    const copy = JSON.parse(readFileSync(`src/messages/${locale}/affiliate-program.json`, "utf8"));
    assert.equal(copy.footerLabel, label);
    assert.notEqual(copy.title, label);
    if (locale === "ar") { assert.ok(copy.description.includes("رافال")); assert.ok(!copy.description.includes("رفل")); }
  }
});
