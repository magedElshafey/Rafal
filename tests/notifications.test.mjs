import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { createTranslator } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { preferences, sample } from "./e2e/notification-fixtures.mjs";

const require = createRequire(import.meta.url);
function load(path, stubs = {}) {
  const code = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => name === "server-only" ? {} : stubs[name] ?? require(name), mod, mod.exports);
  return mod.exports;
}

const parser = load("src/features/notifications/api/parse-notifications.ts");
const { notificationDestination } = load("src/features/notifications/api/notification-destination.ts");
const empty = JSON.parse(readFileSync(new URL("../src/docs/reference/loyalty/fixtures/notifications-empty.json", import.meta.url)));
const envelope = (data, extra={}) => ({success:true, data, ...extra});
const list = item => envelope([item], {meta:{current_page:1,last_page:1,per_page:15,total:1}});
test("populated, empty and out-of-range pages retain their meaning", () => {
  assert.deepEqual(parser.parseNotifications(empty).items, []);
  const page = parser.parseNotifications(list(sample));
  assert.equal(page.items[0].id,sample.id);
  assert.equal(page.items[0].returnId,31);
  assert.equal(page.items[0].isRead,false);
  assert.equal(parser.parseNotifications({...empty,meta:{...empty.meta,current_page:9}}).pagination.current_page,9);
  for(const bad of [null,{}, {...empty,success:false},{...empty,meta:null},list({...sample,id:12}),list({...sample,is_read:0}),list({...sample,id:"12"})]) assert.throws(()=>parser.parseNotifications(bad));
});
test("optional data, dates and event destinations never grant arbitrary navigation", () => {
  const row = patch => parser.parseNotifications(list({...sample,...patch})).items[0];
  assert.equal(notificationDestination(row({})).href,"/account/orders/RF-10047?return_id=31#return-31");
  assert.equal(notificationDestination(row({type:"return.received"})).href,"/account/orders/RF-10047?return_id=31#return-31");
  assert.equal(notificationDestination(row({type:"return.received",data:null})).href,null);
  assert.equal(notificationDestination(row({data:null})).href,"/account/orders/RF-10047");
  assert.equal(notificationDestination(row({type:"order.confirmed"})).href,"/account/orders/RF-10047");
  for(const patch of [{type:"order.future"}, {type:"wishlist.low_stock",data:{product_id:55,url:"https://example.invalid/"}}, {order_number:null},{order_number:"../settings"}]) {
    assert.equal(notificationDestination(row(patch)).href,null);
  }
  assert.equal(row({created_at:"not a date",return_reference:undefined}).createdAt,null);
});
test("unread count and the two preference representations are strictly decoded",()=>{
  for(const n of [0,1,123]) assert.equal(parser.parseUnreadCount(envelope({unread_count:n})),n);
  for(const n of [-1,1.2,"0",null]) assert.throws(()=>parser.parseUnreadCount(envelope({unread_count:n})));
  for(const body of [preferences,{preferences},{...preferences,preferences}]) assert.deepEqual(parser.parsePreferences(envelope(body)),preferences);
  for(const body of [{},{...preferences,order_status:undefined},{...preferences,wishlist_low_stock:1},{...preferences,preferences:{...preferences,order_status:false}}]) assert.throws(()=>parser.parsePreferences(envelope(body)));
});
class ApiError extends Error {constructor({status}) {super();this.status=status;}}
function services() {
  let who = "A";
  const calls=[];
  let response = () => empty;
  const api = load("src/features/notifications/api/notifications-api.server.ts",{
    "./parse-notifications":parser, "next-intl":{hasLocale:(locales,l)=>locales.includes(l)},
    "@/i18n/routing":{routing:{locales:["en-SA","ar-AE"]}},
    "@/features/auth/server/auth-boundary":{getCurrentUser:async()=>who && {id:who}},
    "@/features/auth/server/auth-session":{getAccessToken:async()=>who && "synthetic-"+who},
    "@/lib/api/api-error":{ApiError},
    "@/lib/api/server-api":{serverApi:{request:async r=>{calls.push(r);return response(r);}}},
  });
  const actions=load("src/features/notifications/actions/notification-actions.ts",{
    "../api/notifications-api.server":api,"../api/parse-notifications":parser,"@/lib/api/api-error":{ApiError}
  });
  return {api,actions,calls,setUser:user=>{who=user;},reply:fn=>{response=fn;}};
}
const scope={locale:"en-SA",customer:"A"};
test("scoped authenticated transport rejects guests, stale customers and malformed writes before backend calls",async()=>{
  const s=services();
  await s.api.getNotifications(scope,2);
  assert.deepEqual(s.calls[0].query,{page:2});
  assert.equal(s.calls[0].headers.Authorization,"Bearer synthetic-A");
  assert.equal(s.calls[0].locale,"en-SA");
  s.reply(()=>envelope(null));
  await s.api.markRead(scope,sample.id);
  await s.api.markRead(scope,null);
  assert.deepEqual(s.calls.slice(1).map(r=>[r.path,r.method,r.body]),[["/notifications/"+sample.id+"/read","PATCH",undefined],["/notifications/read-all","POST",undefined]]);
  await assert.rejects(s.api.markRead(scope,"../x"));
  for(const user of [null,"B"]) {
    s.setUser(user);
    assert.equal((await s.actions.changeRead(scope,null)).reason,"expired");
    assert.equal((await s.actions.readCount(scope)).reason,"expired");
  }
  assert.equal(s.calls.length,3);
});
test("save requires a matching confirmed snapshot, reconciles an ambiguous commit, and never retries PUT",async()=>{
  const s=services();
  const changed={...preferences,order_status:false};
  let current=preferences;
  s.reply(r=>{
    if(r.method==="PUT") {assert.deepEqual(r.body,{preferences:changed});current=changed;throw new Error("timeout");}
    return envelope({preferences:current});
  });
  assert.deepEqual(await s.actions.saveSettings(scope,preferences,changed),{ok:true,value:{current:changed,saved:true}});
  assert.deepEqual(s.calls.map(r=>r.method??"GET"),["GET","PUT","GET"]);
  assert.equal((await s.actions.saveSettings(scope,preferences,changed)).value.saved,false);
  s.reply(()=>envelope({order_status:false}));
  assert.equal((await s.actions.saveSettings(scope,preferences,changed)).ok,false);
  assert.equal(s.calls.filter(r=>r.method==="PUT").length,1);
});
test("404, network and uncertain read failures produce safe outcomes without repeating writes",async()=>{
  for(const error of [new ApiError({status:404}),new Error("network"),new Error("timeout")]) {
    const s=services(); s.reply(()=>{throw error});
    assert.deepEqual(await s.actions.changeRead(scope,sample.id),{ok:false,reason:"unavailable"});
    assert.equal(s.calls.length,1);
  }
});

test("both localized error boundaries preserve the installed Next retry behavior",()=>{
  for(const locale of ["ar","en"]) {
    const messages=JSON.parse(readFileSync(new URL("../src/messages/"+locale+"/common.json",import.meta.url),"utf8"));
    const t=createTranslator({locale,namespace:"notificationInbox",messages});
    const Boundary=load("src/app/[locale]/(storefront)/notifications/error.tsx",{
      "next-intl":{useTranslations:()=>t},"@/components/ui/button":{Button:"button"},"@/components/ui/container":{Container:"div"}
    }).default;
    let retries=0;
    const view=Boundary({error:new Error("internal details"),retry:()=>{retries++;}});
    const html=renderToStaticMarkup(view);
    assert.ok(html.includes(t("error")) && html.includes(t("retry")) && !html.includes("internal details"));
    view.props.children[1].props.children[1].props.onClick();
    assert.equal(retries,1);
  }
});
test("only confirmed envelopes or HTTP 204 establish successful mutations",async()=>{
  const s=services();
  s.reply(r=>{r.onResponseStatus(204);return undefined;});
  assert.equal((await s.actions.changeRead(scope,sample.id)).ok,true);
  for(const payload of [undefined,{}, {success:false}]) {
    s.reply(r=>{r.onResponseStatus(200);return payload;});
    assert.equal((await s.actions.changeRead(scope,sample.id)).ok,false);
  }
});
