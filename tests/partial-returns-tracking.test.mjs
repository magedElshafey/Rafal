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

const load = sourceLoader(), dto = load("src/features/order-returns/api/partial-return-dto"), tracking = load("src/features/order-returns/utils/return-tracking");
const contract = readFileSync(path.join(root, "docs/features/partial-returns/api-contract.md"), "utf8").replaceAll("\r\n", "\n");
const example = (start, end) => JSON.parse(/```json\s*([\s\S]*?)```/.exec(contract.slice(contract.indexOf(start), contract.indexOf(end)))[1]);
const raw = () => structuredClone(example("### C3.", "### C4.").data);

test("customer history keeps server page order, totals and strict summary identity", () => {
  const page = example("### C2.", "### C3."); page.data.unshift({ ...page.data[0], id: 202, reference: "RF-10517-R2" }); page.meta.total = 7; page.meta.last_page = 2;
  const parsed = dto.parseCustomerHistory(page); assert.deepEqual(Array.from(parsed.data, r => r.id), [202, 201]); assert.equal(parsed.meta.total, 7);
  page.data[0].id = 201; assert.throws(() => dto.parseCustomerHistory(page));
});
for (const status of ["requested", "approved", "partially_approved", "received", "refunded", "rejected", "cancelled"]) test(`customer ${status} progress never completes future stages`, () => {
  const r = raw(); r.status = status; r.capabilities.can_cancel = true;
  const reviewed = ["approved", "partially_approved", "received", "refunded"].includes(status);
  if (reviewed) r.history.push({ status: "approved", occurred_at: r.created_at });
  if (["received", "refunded"].includes(status)) r.receipt_confirmed_at = r.created_at;
  if (status === "refunded") r.refund = { amount: "162.00", vat: "21.13", refunded_at: r.created_at, method: r.method, lines: r.submission_estimate.lines, fees: [] };
  const p = dto.parseCustomerReturn(r), steps = Array.from(tracking.returnProgress(p));
  assert.equal(p.capabilities.can_cancel, status === "requested");
  assert.deepEqual(steps, [true, reviewed, ["received", "refunded"].includes(status), status === "refunded"]);
});
test("partial review keeps counts, rejection explanation and instructions; failed payment remains processing", () => {
  const r = raw(); r.status = "received"; r.refund_progress = "processing"; r.instructions = "Synthetic instructions";
  Object.assign(r.lines[0], { approved_quantity: 1, rejected_quantity: 1, rejection_reason: "Synthetic reason" });
  Object.assign(r, { attempts: [{ status: "failed", gateway: "PRIVATE" }], audit: ["PRIVATE"], bank_details: { iban: "PRIVATE" } });
  const p = dto.parseCustomerReturn(r); assert.equal(p.lines[0].approved_quantity, 1); assert.equal(p.lines[0].rejection_reason, "Synthetic reason"); assert.equal(p.refund_progress, "processing");
  assert.equal(JSON.stringify(p).includes("PRIVATE"), false); assert.equal(p.refund, null);
});
test("successful refund keeps exact breakdown and safe masked method", () => {
  const r = raw(); r.status = "refunded"; r.refund = { amount: "187.00", vat: "24.39", refunded_at: r.created_at, method: { kind: "bank_transfer", provider_label: null, masked_destination: "**** 0000", iban: "PRIVATE" }, lines: r.submission_estimate.lines, fees: [{ code: "shipping", amount: "25.00", vat: "3.26" }] };
  const p = dto.parseCustomerReturn(r); assert.equal(p.refund.amount, "187.00"); assert.equal(p.refund.fees[0].amount, "25.00"); assert.equal(p.refund.method.iban, undefined);
});
test("unknown lifecycle remains readable without cancellation authority", () => { const r = raw(); r.status = "future_status"; const p = dto.parseCustomerReturn(r); assert.equal(p.status, "unknown"); assert.equal(p.capabilities.can_cancel, false); });
test("legacy history preserves safe historical fields without fabricating quantities", () => {
  const r = example("## 13. Legacy compatibility", "## 14.").data; const p = dto.parseCustomerReturn(r);
  assert.equal(p.reason, "changed_mind"); assert.equal(p.lines, undefined); assert.equal(p.refund, undefined); assert.equal(p.workflow_available, false);
});
test("O1 list/detail parsing preserves original totals and authoritative label and line accounting", () => {
  const parse = load("src/features/orders/api/parse-orders-dto"), map = load("src/features/orders/api/orders-mapper");
  const detail = example("#### GET /orders/{orderNumber}", "#### GET /dashboard/orders");
  const result = map.mapOrderDetails(parse.parseOrderDetailsResponse(detail));
  assert.equal(result.money.total, "700.00"); assert.equal(result.returnSummary.refunded_total, "162.00"); assert.equal(result.returnLines[0].refunded_quantity, 2);
  const list = example("#### GET /orders\n", "#### GET /orders/{orderNumber}");
  for (const label of ["none", "processing", "partial", "full"]) { list.data[0].return_summary.label = label; assert.equal(map.mapOrdersPage(parse.parseOrdersPageResponse(list)).orders[0].returnSummary.label, label); }
});
test("canonical field errors retain line identity through shared HTTP transport and safe server mapping", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ code: "INVALID_REQUEST", errors: { "lines.0.quantity": ["PRIVATE"] }, field_errors: [{ path: "lines.0.quantity", code: "INVALID_QUANTITY", order_line_id: 102 }] }, { status: 422 });
  try {
    const l = sourceLoader({ "@/features/auth/server/auth-session": { getAccessToken: async () => "fixture" }, "./return-guest-fixture": {}, "@/lib/api/server-api": {} });
    const client = l("src/lib/api/http-client").createHttpClient({ baseUrl: new URL("http://localhost") });
    try { await client.request({ path: "/test", method: "POST" }); assert.fail(); } catch (error) { const safe = l("src/features/order-returns/server/partial-returns.server").validationFields(error); assert.deepEqual(Array.from(safe), ["lines.0.quantity"]); assert.equal(JSON.stringify(safe).includes("PRIVATE"), false); }
  } finally { globalThis.fetch = original; }
});
test("notification destinations are order scoped and never accept server URLs or credentials", () => {
  const d = { type: "order_return", order_number: "RF-10517", return_id: 201, country_code: "SA" };
  assert.equal(tracking.returnDestination(d).href, "/account/orders/RF-10517?return_id=201#return-201");
  assert.equal(tracking.returnDestination(d, true).href, "/track-order?order=RF-10517&return_id=201");
  for (const v of [{ ...d, order_number: "https://foreign.invalid" }, { ...d, country_code: "US" }, { ...d, return_id: 0 }, { type: "url", url: "https://foreign.invalid" }]) assert.equal(tracking.returnDestination(v), null);
});
test("C6 preserves explicit country authorization in the existing transport gate", () => {
  const { backendRequest } = load("src/lib/api/backend-request");
  for (const locale of ["en-SA", "ar-AE"]) {
    const request = backendRequest(locale, { path: "/orders/RF-10517/returns/RF-10517-R1/cancel", method: "POST" }, undefined, true);
    assert.equal(new Headers(request.headers).get("X-Country"), locale.slice(3));
  }
});
test("Laravel history preserves zero amounts and safely presents incomplete settlement in both languages", () => {
  const {createElement} = require("react");
  const {renderToStaticMarkup} = require("react-dom/server");
  for (const lang of ["ar","en"]) {
    const messages=JSON.parse(readFileSync(path.join(root,"src/messages",lang,"account.json"),"utf8")).returnTracking;
    const locale=lang+"-SA";
    const load=sourceLoader({
      "next-intl":{useLocale:()=>locale,useTranslations:()=> (key,params)=>String(messages[key]??key).replace("{amount}",params?.amount??"")},
      "@/i18n/navigation":{useRouter:()=>({})}, "@/components/ui/rafal-modal":{ConfirmDialog:()=>null},
      "../server/partial-return-actions":{}, "@/components/ui/button":{Button:"button"}
    });
    const {ReturnHistoryView}=load("src/features/order-returns/components/return-history-view");
    const {formatOrderMoney,formatOrderDate}=load("src/features/orders/utils/order-formatters");
    const render=(method,refunded_at)=>renderToStaticMarkup(createElement(ReturnHistoryView,{initial:[{id:6,reference:"R6",order_number:"ORD",status:{value:"refunded",label:"Historical status"},refund:{amount:"0.00",currency:"SAR",method,refunded_at}}],order:"ORD",guest:true}));
    for(const stamp of [null,undefined,"","invalid"]){
      const html=render(null,stamp);
      assert.ok(html.includes(messages.recordedRefundAmount.replace("{amount}",formatOrderMoney(locale,"0.00","SAR"))));
      assert.ok(html.includes(messages.refundMethodUnavailable) && html.includes(messages.refundDateUnavailable));
      assert.match(html,/Historical status/);assert.doesNotMatch(html,/1970|Invalid Date/);
    }
    const date="2026-10-27T21:30:49+03:00";
    const html=render({value:"card",label:"Card"},date);
    assert.ok(html.includes(formatOrderDate(locale,date)) && html.includes("Card"));
  }
});

