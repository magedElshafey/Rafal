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
const plain = value => JSON.parse(JSON.stringify(value));
// Synthetic fixtures based on supplied contract fragments, not live captures.
const fixture = (data = {}) => ({ success: true, message: "Synthetic programme", data: {
  accepting: true, show_join_link: true, is_affiliate: false, discount_percent: 10,
  terms_page: { id: 42, slug: "selected-terms", title: "Selected terms" }, my_application: null, ...data,
} });

const application = status => ({ id: 7, status, rejection_reason: null, created_at: "2026-12-01T16:27:54+03:00" });
function harness() {
  const state = { token: null, payload: fixture(), status: 200, calls: [], cookieReads: 0 };
  const modules = new Map();
  function load(relative) {
    const base = path.resolve(root, relative);
    const filename = [base, `${base}.ts`].find(existsSync);
    if (modules.has(filename)) return modules.get(filename).exports;
    const loaded = { exports: {} };
    modules.set(filename, loaded);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    vm.runInNewContext(outputText, {
      module: loaded, exports: loaded.exports, URL, Headers, FormData, AbortSignal, DOMException, setTimeout,
      process: { env: { NODE_ENV: "test" } },
      fetch: async (url, options) => {
        state.calls.push({ url: String(url), ...options });
        return Response.json(state.payload, { status: state.status });
      },
      require: specifier => {
        if (specifier === "server-only") return {};
        // This unit harness does not simulate React render-cache semantics.
        if (specifier === "react") return { cache: fn => fn };
        if (specifier === "next/headers") return { cookies: async () => {
          state.cookieReads++;
          return { get: name => name === "rafal_auth_access_token" && state.token ? { value: state.token } : undefined };
        } };
        if (specifier === "@/config/server-env") return { serverEnv: { apiBaseUrl: new URL("https://synthetic.invalid/api/v1") } };
        if (specifier.startsWith("@/")) return load(`src/${specifier.slice(2)}`);
        if (specifier.startsWith(".")) return load(path.resolve(path.dirname(filename), specifier));
        return require(specifier);
      },
    }, { filename });
    return loaded.exports;
  }
  return { state, load };
}

const h = harness();
const { parseAffiliateProgramResponse: parse, AffiliateProgramContractError } = h.load("src/features/affiliate-program/api/parse-affiliate-program");
const { interpretAffiliateProgram: interpret } = h.load("src/features/affiliate-program/utils/interpret-affiliate-program");

test("confirmed envelope, numeric percent and environment-dependent terms metadata survive parsing", () => {
  assert.deepEqual(plain(parse(fixture())), fixture());
});

test("guide decimal strings retain precision and nullable metadata remains null", () => {
  const input = fixture({ discount_percent: "10.000000000000000001", terms_page: null });
  assert.deepEqual(plain(parse(input)), input);
});

test("verified GET envelope supports omitted message and application fields reject malformed metadata", () => {
  const input = fixture(); delete input.message;
  assert.deepEqual(plain(parse(input)), input);
  for (const patch of [{ id: 0 }, { id: "7" }, { created_at: null }, { created_at: "not a date" }, { created_at: "2026-12-01" }, { rejection_reason: {} }, { rejection_reason: undefined }]) {
    assert.throws(() => parse(fixture({ my_application: { ...application("pending"), ...patch } })), AffiliateProgramContractError);
  }
});

test("POST uses the existing transport, bearer identity and nested programme response without retries", async () => {
  const { state, load } = harness();
  state.payload = fixture({ my_application: application("pending") });
  const { submitAffiliateApplication } = load("src/features/affiliate-program/api/affiliate-program-api.server");
  const body = { email: "synthetic@example.test", platform: "instagram", account_handle: "@synthetic", followers_range: "lt_1k", other_accounts: [], terms_accepted: true };
  const result = await submitAffiliateApplication("ar", "synthetic", body);
  assert.equal(result.programme.myApplication.id, 7);
  assert.equal(result.programme.myApplication.createdAt, application("pending").created_at);
  assert.equal(state.calls[0].url, "https://synthetic.invalid/api/v1/affiliate-program/applications");
  assert.equal(state.calls[0].method, "POST");
  assert.equal(state.calls[0].headers.get("Authorization"), "Bearer synthetic");
  assert.equal(state.calls[0].headers.get("Accept-Language"), "ar");
  assert.deepEqual(JSON.parse(state.calls[0].body), body);
  state.status = 503; state.payload = { success: false, message: "Unavailable" };
  await assert.rejects(submitAffiliateApplication("en", "synthetic", body));
  assert.equal(state.calls.length, 2);
});

for (const status of ["pending", "rejected", "approved"]) {
  test(`${status} retains verified metadata; private details are excluded`, () => {
    const result = parse(fixture({ my_application: { ...application(status), internal_note: "private" } }));
    assert.deepEqual(plain(result.data.my_application), application(status));
  });
}

test("false/malformed envelopes and absent required fields fail closed", () => {
  for (const value of [null, [], {}, { ...fixture(), success: false }, { ...fixture(), success: "true" },
    { ...fixture(), message: null }, { ...fixture(), data: null }]) {
    assert.throws(() => parse(value), AffiliateProgramContractError);
  }
  for (const key of Object.keys(fixture().data)) {
    const value = fixture();
    delete value.data[key];
    assert.throws(() => parse(value), AffiliateProgramContractError, key);
  }
});

test("booleans cannot be coerced from strings, null or numbers", () => {
  for (const key of ["accepting", "show_join_link", "is_affiliate"]) {
    for (const value of ["true", 1, null, {}]) {
      assert.throws(() => parse(fixture({ [key]: value })), AffiliateProgramContractError);
    }
  }
});

test("unknown and malformed application states never become no application", () => {
  for (const my_application of [{}, [], "pending", { status: null }, { status: "unknown" }, { status: "Pending" }]) {
    assert.throws(() => parse(fixture({ my_application })), AffiliateProgramContractError);
  }
});

test("malformed percent and terms fields fail closed", () => {
  for (const discount_percent of [null, -1, NaN, Infinity, "", "-1", "1e2", " 10 ", {}, true]) {
    assert.throws(() => parse(fixture({ discount_percent })), AffiliateProgramContractError);
  }
  for (const terms_page of [{}, [], { id: 0, slug: "x", title: "X" },
    { id: "42", slug: "x", title: "X" }, { id: 42, slug: "", title: "X" }, { id: 42, slug: "x", title: null }]) {
    assert.throws(() => parse(fixture({ terms_page })), AffiliateProgramContractError);
  }
});

for (const locale of ["ar", "en"]) {
  for (const token of [null, "synthetic-customer-token"]) {
    test(`${locale} ${token ? "customer" : "guest"} GET uses real adapters and server cookie identity`, async () => {
      const { state, load } = harness();
      state.token = token;
      const { getAffiliateProgram } = load("src/features/affiliate-program/server/affiliate-program-boundary");
      const result = await getAffiliateProgram(locale);
      assert.equal(state.cookieReads, 1);
      assert.equal(state.calls.length, 1);
      const request = state.calls[0];
      assert.equal(request.url, "https://synthetic.invalid/api/v1/affiliate-program");
      assert.equal(request.method, "GET");
      assert.equal(request.headers.get("Authorization"), token ? `Bearer ${token}` : null);
      assert.equal(request.headers.get("Accept-Language"), locale);
      assert.equal(request.headers.get("X-Locale"), locale);
      assert.equal(request.headers.get("X-Cart-Token"), null);
      assert.equal(request.body, undefined);
      assert.notEqual(request.cache, "force-cache");
      assert.equal(result.state.audience, token ? "customer" : "guest");
      assert.equal(result.state.eligibility, token ? "eligible" : "blocked");
      assert.deepEqual(plain(result.programme.termsPage), fixture().data.terms_page);
      assert.equal(JSON.stringify(result).includes("synthetic-customer-token"), false);
    });
  }
}

test("read boundary does not retain a prior customer's programme or infer status from a profile", async () => {
  const { state, load } = harness();
  const { getAffiliateProgram } = load("src/features/affiliate-program/server/affiliate-program-boundary");
  state.token = "synthetic-one";
  state.payload = fixture({ is_affiliate: true, show_join_link: false, my_application: application("approved") });
  assert.equal((await getAffiliateProgram("en")).state.applicationStatus, "approved");
  state.token = "synthetic-two";
  state.payload = fixture({ my_application: application("pending") });
  assert.equal((await getAffiliateProgram("en")).state.applicationStatus, "pending");
  state.token = null;
  state.payload = fixture({ show_join_link: false });
  const guest = await getAffiliateProgram("en");
  assert.equal(guest.state.audience, "guest");
  assert.equal(guest.state.applicationStatus, "none");
  assert.equal(state.calls.length, 3);
});

test("401 propagates without a guest fallback or cookie mutation", async () => {
  const { state, load } = harness();
  state.token = "synthetic-expired";
  state.status = 401;
  state.payload = { success: false, message: "Unauthorized", errors: {} };
  const { getAffiliateProgram } = load("src/features/affiliate-program/server/affiliate-program-boundary");
  await assert.rejects(getAffiliateProgram("en"), error => error.status === 401);
  assert.equal(state.calls.length, 1);
  assert.equal(state.token, "synthetic-expired");
});

test("malformed success propagates as a contract failure and private fields never enter the domain", async () => {
  const { state, load } = harness();
  const { getAffiliateProgram } = load("src/features/affiliate-program/server/affiliate-program-boundary");
  state.payload = fixture({ my_application: {} });
  await assert.rejects(getAffiliateProgram("en"), { name: "AffiliateProgramContractError" });
  state.payload = fixture({ commission_base: "private", my_application: { ...application("pending"), email: "private" } });
  state.payload.data.terms_page.internal_note = "private";
  const result = await getAffiliateProgram("en");
  assert.equal(JSON.stringify(result).includes("private"), false);
});

test("availability and history stay independent across all confirmed states", async () => {
  const { state, load } = harness();
  const { getAffiliateProgramFromApi } = load("src/features/affiliate-program/api/affiliate-program-api.server");
  for (const accepting of [true, false]) for (const status of [null, "pending", "rejected", "approved"]) {
    state.payload = fixture({ accepting, is_affiliate: status === "approved", show_join_link: status !== "approved",
      my_application: status === null ? null : application(status) });
    const programme = await getAffiliateProgramFromApi("en", "synthetic");
    const before = plain(programme);
    const result = interpret(programme, "customer");
    assert.equal(result.availability, accepting ? "open" : "closed");
    assert.equal(result.applicationStatus, status ?? "none");
    assert.equal(result.eligibility, accepting && status === null ? "eligible" : "blocked");
    assert.equal(result.showJoinLink, status !== "approved");
    assert.deepEqual(plain(programme), before);
  }
});

test("inconsistent flags remain separate and cannot unlock eligibility", async () => {
  const { state, load } = harness();
  const { getAffiliateProgramFromApi } = load("src/features/affiliate-program/api/affiliate-program-api.server");
  for (const patch of [
    { is_affiliate: true, my_application: null },
    { is_affiliate: false, my_application: application("approved") },
    { show_join_link: false, my_application: null },
  ]) {
    state.payload = fixture(patch);
    const result = interpret(await getAffiliateProgramFromApi("en", "synthetic"), "customer");
    assert.equal(result.eligibility, "blocked");
    assert.equal(result.isAffiliate, state.payload.data.is_affiliate);
    assert.equal(result.applicationStatus, state.payload.data.my_application?.status ?? "none");
  }
});

test("terms availability is separate from programme eligibility, not invented consent", async () => {
  const { state, load } = harness();
  state.payload = fixture({ terms_page: null });
  const { getAffiliateProgramFromApi } = load("src/features/affiliate-program/api/affiliate-program-api.server");
  const programme = await getAffiliateProgramFromApi("en", "synthetic");
  const result = interpret(programme, "customer");
  assert.equal(result.termsAvailable, false);
  assert.equal(result.eligibility, "eligible");
  assert.equal(interpret(programme, "guest").eligibility, "blocked");
});
