import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createReturnHttp } from "../scripts/partial-returns/http.mjs";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);

function sourceLoader(overrides = {}, globals = {}) {
  const modules = new Map();
  function load(relativePath) {
    const base = path.join(root, relativePath);
    const filename = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
    assert.ok(filename, `Resolve ${relativePath}`);
    if (modules.has(filename)) return modules.get(filename).exports;
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    const loaded = { exports: {} };
    modules.set(filename, loaded);
    vm.runInNewContext(outputText, {
      AbortController,
      AbortSignal,
      console,
      Date,
      DOMException,
      FormData,
      Headers,
      Intl,
      module: loaded,
      exports: loaded.exports,
      process,
      Request,
      Response,
      URL,
      URLSearchParams,
      fetch: (...args) => globalThis.fetch(...args),
      ...globals,
      require: (specifier) => {
        if (specifier in overrides) return overrides[specifier];
        if (specifier === "server-only") return {};
        if (specifier.startsWith("@/")) return load(`src/${specifier.slice(2)}`);
        if (specifier.startsWith(".")) {
          return load(
            path
              .relative(root, path.resolve(path.dirname(filename), specifier))
              .replaceAll("\\", "/"),
          );
        }
        return require(specifier);
      },
    }, { filename });
    return loaded.exports;
  }
  return load;
}

const load = sourceLoader();
const dto = load("src/features/order-returns/api/partial-return-dto");
const form = load("src/features/order-returns/utils/partial-return-form");
const service = createReturnHttp();
const order = service.domain.ledger.get("RF-10517");
const rawContext = () => structuredClone(service.projections.context(order));
const context = () => dto.parseReturnContext(rawContext());
const draft = (update = {}) => ({ 101: { quantity: 2, reason: "no_longer_needed", note: "", evidence: [], unresolved: false, ...update } });
const bank = { iban: "", account_holder: "" };
const actor = service.actor({ headers: { authorization: "Bearer rafal-local-customer-901", "x-country-code": "SA" } });
const quote = () => dto.parseCustomerQuote(service.domain.quote(order, null, actor, { expected_order_version: 1, lines: form.selectionOf(draft()) }, "customer"));

test("customer context parser preserves historical identities, money, policy and reason restrictions", () => {
  const c = context(); assert.equal(c.lines[0].order_line_id, 101); assert.equal(c.lines[0].paid_line_amount, "405.00");
  assert.equal(c.lines[1].engraving_text, "TEST"); assert.equal(c.lines[1].allowed_reason_codes.length, 3);
  assert.equal(c.policy.max_file_bytes, 5000000); assert.equal(c.policy.max_customer_files_per_line, 4);
});
test("customer parser fails closed on malformed capabilities, quantities, money and duplicate identities", () => {
  for (const mutate of [r => r.eligibility.can_create = "true", r => r.lines[0].quantities.available_quantity = -1, r => r.paid_total = 700, r => r.lines.push(r.lines[0]), r => r.policy.max_file_bytes = 5242880, r => r.refund_method.kind = "unknown"]) {
    const raw = rawContext(); mutate(raw); assert.throws(() => dto.parseReturnContext(raw));
  }
});
test("eligibility is authoritative, including open, unavailable historical finance and zero remaining quantity", () => {
  const c = context(); c.eligibility.can_create = false; assert.equal(form.validateReturnDraft(c, draft(), bank).form, "unavailable");
  c.eligibility.can_create = true; c.financial_data_status = "legacy_unverified"; assert.equal(form.validateReturnDraft(c, draft(), bank).form, "unavailable");
  c.financial_data_status = "available"; c.lines[0].quantities.available_quantity = 0; assert.equal(form.validateReturnDraft(c, draft(), bank)[101], "quantityChanged");
});
test("selection uses stable line IDs and enforces authoritative integer quantity bounds", () => {
  assert.equal(form.validateReturnDraft(context(), {}, bank).form, "selectionRequired");
  for (const quantity of [6, 1.5, -1]) assert.equal(form.validateReturnDraft(context(), draft({ quantity }), bank)[101], "quantityChanged");
  const c = context(); c.lines[0].quantities.available_quantity = 3; assert.equal(Object.keys(form.validateReturnDraft(c, draft({ quantity: 3 }), bank)).length, 0);
  assert.equal(form.selectionOf(draft())[0].order_line_id, 101);
});
test("personalized reasons and per-line required evidence follow backend policy", () => {
  const d = { 102: { ...draft()[101], reason: "no_longer_needed" } };
  assert.equal(form.validateReturnDraft(context(), d, bank)[102], "reasonRequired");
  d[102].reason = "engraving_error"; assert.equal(form.validateReturnDraft(context(), d, bank)[102], "evidenceRequired");
  d[102].evidence = [801]; assert.equal(Object.keys(form.validateReturnDraft(context(), d, bank)).length, 0);
  d[102].unresolved = true; assert.equal(form.validateReturnDraft(context(), d, bank)[102], "evidenceRequired");
});
test("Other needs a note, all notes obey 500 characters, unresolved and excessive files block submission", () => {
  assert.equal(form.validateReturnDraft(context(), draft({ reason: "other" }), bank)[101], "noteRequired");
  assert.equal(form.validateReturnDraft(context(), draft({ note: "a".repeat(501) }), bank)[101], "noteRequired");
  assert.equal(form.validateReturnDraft(context(), draft({ evidence: [1, 2, 3, 4, 5] }), bank)[101], "evidenceRequired");
  assert.equal(form.validateReturnDraft(context(), draft({ unresolved: true }), bank)[101], "evidenceRequired");
});
test("authoritative quote stays valid for notes, evidence and bank edits but not selection/version/scope changes", () => {
  const q = quote(), c = context(); assert.equal(q.amount, "162.00"); assert.equal(form.quoteMatches(q, c, draft()), true);
  assert.equal(form.quoteMatches(q, c, draft({ note: "updated", evidence: [801] })), true);
  assert.equal(form.quoteMatches(q, c, draft({ quantity: 3 })), false);
  assert.equal(form.quoteMatches(q, c, draft({ reason: "damaged" })), false);
  c.order_version++; assert.equal(form.quoteMatches(q, c, draft()), false);
  assert.equal(form.quoteMatches({ ...q, currency: "AED" }, context(), draft()), false);
  assert.equal(form.quoteMatches({ ...q, cap_passed: false }, context(), draft()), false);
});
test("COD validation verifies SA format and modulo-97 without restricting real UI to the synthetic fixture", () => {
  assert.equal(form.validSaudiIban("SA5300000000000000000000"), false, "historical simulator fixture has an invalid checksum");
  assert.equal(form.validSaudiIban("SA1000000000000000000000"), true);
  assert.equal(form.validSaudiIban("SA5400000000000000000000"), false);
  assert.equal(form.validSaudiIban("AE5300000000000000000000"), false);
  assert.equal(form.validSaudiIban("sa10 0000 0000 0000 0000 0000"), true);
  // Another checksum-valid generated synthetic value proves the UI does not whitelist one IBAN.
  const body = "00000000000000000001"; const checksum = String(98n - BigInt(body + "281000") % 97n).padStart(2, "0");
  assert.equal(form.validSaudiIban(`SA${checksum}${body}`), true);
  const c = context(); c.refund_method.kind = "bank_transfer";
  assert.equal(form.validateReturnDraft(c, draft(), bank).iban, "invalidIban");
  assert.equal(form.validateReturnDraft(c, draft(), { iban: "SA1000000000000000000000", account_holder: " " }).holder, "holderRequired");
});

test("transport binary evidence is opt-in and preserves normalized unauthorized errors", async () => {
  let response = new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } });
  const l = sourceLoader({}, { fetch: async () => response });
  const { createHttpClient } = l("src/lib/api/http-client");
  const client = createHttpClient({ baseUrl: new URL("http://127.0.0.1:1") });
  const blob = await client.request({ path: "/evidence", responseType: "blob", retry: false });
  assert.equal(blob.type, "image/png"); assert.equal(blob.size, 4);
  response = Response.json({ success: false, code: "UNAUTHENTICATED" }, { status: 401 });
  await assert.rejects(client.request({ path: "/evidence", responseType: "blob", retry: false }), e => e.status === 401 && e.code === "UNAUTHENTICATED");
});
test("legacy receipt remains a discriminated record without invented lines", () => {
  const legacy = dto.parseCustomerReturn({ contract_kind: "legacy_return_v0", id: 91, order_number: "RF-10520", status: "pending", order_id: 10520, reason: "other", comment: null, decision_note: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z", workflow_available: false });
  assert.equal(legacy.contract_kind, "legacy_return_v0"); assert.equal(legacy.lines, undefined);
  assert.throws(() => dto.parseCustomerReturn({ contract_kind: "unknown" }));
});

test("submitted receipt parses accepted RC.2 example and retains its snapshot without a reusable token", () => {
  const contract = readFileSync(path.join(root, "docs/features/partial-returns/api-contract.md"), "utf8");
  const section = contract.slice(contract.indexOf("### C3."), contract.indexOf("### C4."));
  const envelope = JSON.parse(/```json\s*([\s\S]*?)```/.exec(section)[1]);
  const receipt = dto.parseCustomerReturn(dto.unwrapReturn(envelope));
  assert.equal(receipt.reference, "RF-10517-R1"); assert.equal(receipt.submission_estimate.amount, "162.00");
  assert.equal(receipt.submission_estimate.quote_token, null); assert.equal(receipt.bank_details, undefined);
});

test("guest fixture permits same-origin reads only in explicit local development and never mixes account cookies", async () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, RAFAL_RETURN_GUEST_FIXTURE: process.env.RAFAL_RETURN_GUEST_FIXTURE };
  let incoming = new Headers({ host: "localhost:3108", "sec-fetch-site": "same-origin" }), account = false;
  const l = sourceLoader({
    "next/headers": { headers: async () => incoming, cookies: async () => ({ get: key => key === "rafal_auth_access_token" ? account ? { value: "account" } : undefined : { value: "a".repeat(43) } }) },
    "@/config/server-env": { serverEnv: { apiBaseUrl: new URL("http://127.0.0.1:3111"), siteUrl: new URL("http://localhost:3108") } },
    "@/lib/api/server-api": { serverApi: {} },
  });
  const fixture = l("src/features/order-returns/server/return-guest-fixture");
  try {
    process.env.NODE_ENV = "development"; process.env.RAFAL_RETURN_GUEST_FIXTURE = "1";
    assert.equal(Object.keys(await fixture.returnGuestFixtureHeaders(true)).length, 1);
    assert.equal(Object.keys(await fixture.returnGuestFixtureHeaders()).length, 0, "mutations still require exact Origin");
    incoming.set("origin", "https://foreign.invalid"); assert.equal(Object.keys(await fixture.returnGuestFixtureHeaders(true)).length, 0);
    incoming.set("origin", "http://localhost:3108"); account = true; assert.equal(Object.keys(await fixture.returnGuestFixtureHeaders(true)).length, 0);
    account = false; process.env.NODE_ENV = "production"; assert.equal(Object.keys(await fixture.returnGuestFixtureHeaders(true)).length, 0);
  } finally { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});
test("evidence parser rejects warehouse data and preserves protected metadata without storage URLs", () => {
  const e = { id: 801, order_id: 10517, order_line_id: 101, return_id: null, purpose: "customer_request", condition: null, media_type: "image/heic", size_bytes: 20, state: "uploaded", preview_supported: false, storage_path: "private" };
  assert.equal(dto.parseReturnEvidence(e).storage_path, undefined); assert.equal(dto.parseReturnEvidence(e).preview_supported, false);
  assert.equal(dto.parseReturnEvidence(JSON.parse(JSON.stringify(dto.parseReturnEvidence(e)))).id, 801);
  assert.throws(() => dto.parseReturnEvidence({ ...e, purpose: "warehouse_receipt" }));
});
test("Laravel customer reads and commands preserve authentication, selection and return identity", async () => {
  let token=null,seen;
  let data={can_request:false,blocked_reason:"An open return exists",lines:[{order_item_id:296,returnable:1}]};
  const load=sourceLoader({
    "@/features/auth/server/auth-session":{getAccessToken:async()=>token},
    "@/lib/api/server-api":{serverApi:{request:async config=>{seen=config;return {success:true,data};}}},
  });
  const reads=load("src/features/order-returns/server/partial-returns.server");
  const actions=load("src/features/order-returns/server/partial-return-actions");
  await assert.rejects(reads.readReturnContext("en-SA","RF-10517"));
  token="synthetic-account";
  assert.equal((await reads.readReturnContext("en-SA","RF-10517")).can_request,false);
  assert.equal(seen.path,"/orders/RF-10517/returns/eligibility");
  assert.equal(new Headers(seen.headers).get("Authorization"),"Bearer synthetic-account");
  assert.equal(seen.retry,false);
  data={total:"127.65",currency:"SAR",vat:"16.65",fees:"0.00",fees_vat:"0.00",points:0,refund_method:{value:"card",label:"Card"},lines:[{order_item_id:296,units:1}]};
  assert.equal((await actions.quoteCustomerReturn("en-SA","RF-10517",[{order_item_id:296,quantity:1,reason:"other"}])).ok,true);
  assert.equal(seen.path,"/orders/RF-10517/returns/estimate");
  assert.equal(JSON.stringify(seen.body),'{"lines":[{"order_item_id":296,"quantity":1}]}');
  data=[{id:10,reference:"RF-10517-R1",order_number:"RF-10517",status:{value:"requested",label:"Awaiting review"}}];
  assert.equal((await reads.readReturnHistory("en-SA","RF-10517"))[0].id,10);
  await assert.rejects(reads.readReturnHistory("en-SA","RF-OTHER"));
  await actions.cancelCustomerReturn("en-SA","RF-10517","RF-10517-R1");
  assert.equal(seen.path,"/orders/RF-10517/returns/RF-10517-R1/cancel");assert.equal(seen.body,undefined);
});
test("multipart submission authenticates, enforces origin, and forwards indexed files and notes", async () => {
  let token=null, forwarded;
  const record={id:10,reference:"RF-TEST-R1",order_number:"RF-TEST",status:{value:"requested",label:"Awaiting review"}};
  const load=sourceLoader({
    "@/features/auth/server/auth-session":{getAccessToken:async()=>token},
    "@/lib/api/server-api":{serverApi:{request:async options=>{
      if(options.path.endsWith("/eligibility"))return {success:true,data:{can_request:true,lines:[{returnable:1}]}};
      forwarded=options;return {success:true,data:record};
    }}}
  },{File,TransformStream});
  const {POST}=load("src/app/api/orders/[orderNumber]/returns/route");
  const target="https://store.invalid", params={params:Promise.resolve({orderNumber:"RF-TEST"})};
  const make=(origin=target)=>{
    const body=new FormData();
    body.append("lines[0][order_item_id]","296");body.append("lines[0][quantity]","1");body.append("lines[0][reason]","damaged");
    body.append("lines[0][photos][]",new File(["image"],"photo.png",{type:"image/png"}));
    return new Request(target+"/api/orders/RF-TEST/returns",{method:"POST",headers:{origin,"Accept-Language":"en-SA"},body});
  };
  assert.equal((await POST(make(),params)).status,401);
  token="synthetic-account";
  assert.equal((await POST(make("https://other.invalid"),params)).status,403);
  const response=await POST(make(),params);
  assert.equal(response.status,201);assert.equal((await response.json()).reference,record.reference);
  assert.equal(forwarded.path,"/orders/RF-TEST/returns");
  assert.equal(forwarded.body.get("lines[0][photos][]").name,"photo.png");
  assert.equal(forwarded.body.has("quote_token"),false);
});
test("My Returns requests the account collection and preserves server pagination",async()=>{
  let seen;
  const load=sourceLoader({
    "@/features/auth/server/auth-session":{getAccessToken:async()=>"synthetic-account"},
    "@/lib/api/server-api":{serverApi:{request:async options=>{seen=options;return {success:true,data:[],meta:{current_page:2,last_page:3}};}}},
  });
  const result=await load("src/features/order-returns/server/partial-returns.server").readAccountReturns("ar-SA","closed",2);
  assert.equal(seen.path,"/returns");assert.equal(seen.query.filter,"closed");assert.equal(seen.query.per_page,20);
  assert.equal(seen.query.page,2);assert.equal(result.meta.last_page,3);assert.equal(result.items.length,0);
});
test("My Returns keeps records visible when pagination boundaries are unavailable", async () => {
  const record = {id: 7, reference: "R-7", order_number: "ORD", status: {value: "requested", label: "New"}, items: []};
  const load = sourceLoader({
    "@/features/auth/server/auth-session": {getAccessToken: async () => "synthetic-account"},
    "@/lib/api/server-api": {serverApi: {request: async () => ({success: true, data: [record], meta: {}})}},
  });
  const result = await load("src/features/order-returns/server/partial-returns.server").readAccountReturns("en-SA", "all", 1);
  assert.equal(result.items[0].reference, "R-7");
  assert.equal(result.meta, null);
});
test("D12 readiness follows each selected item's current reason and attached photos", () => {
  const { isReturnLineReady } = sourceLoader()("src/features/order-returns/api/laravel-returns");
  const reasons = ["damaged", "not_as_described", "engraving_error", "no_longer_needed", "other"];
  const line = { returnable: 1, allowed_reasons: reasons.map(value => ({value})) };
  const file = new File(["test"], "test.png", {type:"image/png"});
  const first = {quantity:1, reason:"damaged", files:[file]};
  const second = {quantity:1, reason:"", files:[]};
  const ready = () => [first,second].every(row => isReturnLineReady(line,row));
  for(const reason of reasons.slice(0,3)){
    second.reason = reason;
    assert.equal(ready(),false);
    second.files.push(file);
    assert.equal(ready(),true);
    second.files.pop();
    assert.equal(ready(),false);
  }
  for(const reason of reasons.slice(3)){
    second.reason = reason;
    assert.equal(ready(),true);
  }
});
test("D12 multipart route rejects a missing indexed photo before forwarding and accepts optional photos", async () => {
  let commands = 0;
  const load=sourceLoader({
    "@/features/auth/server/auth-session":{getAccessToken:async()=>"synthetic"},
    "@/lib/api/server-api":{serverApi:{request:async ({path})=>{
      if(path.endsWith("/eligibility"))return {success:true,data:{can_request:true,lines:[{returnable:1},{returnable:1}]}};
      commands++;
      return {success:true,data:{id:1,reference:"RF-TEST-R1",order_number:"RF-TEST",status:{value:"requested",label:"Requested"}}};
    }}}
  },{File,TransformStream});
  const {POST}=load("src/app/api/orders/[orderNumber]/returns/route");
  const send=async reason=>{
    const body=new FormData();
    for(const [i,r] of ["damaged",reason].entries()){
      body.set(`lines[${i}][order_item_id]`,String(i+1));
      body.set(`lines[${i}][quantity]`,"1");
      body.set(`lines[${i}][reason]`,r);
    }
    body.append("lines[0][photos][]",new File(["test"],"photo.png",{type:"image/png"}));
    const origin="https://store.invalid";
    return POST(new Request(origin+"/api/orders/RF-TEST/returns",{method:"POST",headers:{origin,"Accept-Language":"en-SA"},body}),{params:Promise.resolve({orderNumber:"RF-TEST"})});
  };
  const invalid=await send("engraving_error");
  assert.equal(invalid.status,422);
  assert.deepEqual((await invalid.json()).fields,["lines.1.photos"]);
  assert.equal(commands,0);
  assert.equal((await send("other")).status,201);
  assert.equal(commands,1);
});

