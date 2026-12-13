// Synthetic storefront contracts used exclusively by the loopback fixture.
export const preferences = {order_status: true, promotional_offer: false, account_security: true, wishlist_low_stock: true};
export const sample = {
  id: "68726147-9a7a-421e-a286-ad0976be5fb7", type: "return.approved", title: "Return approved",
  body: "Your return request has been approved.", order_number: "RF-10047", return_reference: "RF-10047-R1",
  data: {return_id: 31}, is_read: false, read_at: null, created_at: "2026-12-12T17:22:25+03:00",
};
const users = new Map();
export async function notificationFixture(req, url, raw) {
  const token = req.headers.authorization;
  if (url.pathname === "/countries") return {data:["SA","AE"].map(code => ({code, name:code, locales:["ar","en"], default_locale:"ar", is_default:code==="SA", dial_code:code==="SA"?"966":"971", currency:{code:code==="SA"?"SAR":"AED",symbol:code==="SA"?"SAR":"AED",decimals:2}}))};
  if (token === "Bearer synthetic-inbox-expired" && url.pathname === "/auth/me") return {status:401};
  const match = /^Bearer synthetic-inbox-(a|b)(?:-([a-z]+))?$/.exec(token ?? "");
  const customer = match ? (match[1] === "a" ? 11 : 12) : null;
  const scenario = match?.[2];
  if (url.pathname === "/auth/me" && customer) return {data: {id: customer, first_name: "Fixture", last_name: "Customer", email: null, phone: "+966501234567", profile_complete: true, created_at: sample.created_at}};
  if (!/^\/(notifications(?:\/|$)|notification-preferences$)/.test(url.pathname)) return null;
  if (!customer) return {status: 401};
  const key = token + ":" + req.headers["x-country"];
  if (!users.has(key)) users.set(key, {seen: new Set(), listReads: 0, prefs: {...preferences}});
  const state = users.get(key);
  if (scenario === "offpage" && req.method === "POST" && url.pathname === "/notifications/fixture-arrival") state.arrived = true;
  const items = Array.from({length: customer === 11 ? 3 : 0}, (_, i) => {
    const id = sample.id.slice(0,-1) + i;
    const arabic = req.headers["x-locale"] === "ar";
    return {...sample, id, type: [sample.type, "unknown.future", "wishlist.low_stock"][i],
      title: arabic ? "طلب الإرجاع " + i : "Return update " + i,
      body: (arabic ? "تفاصيل إشعار العميل " : "Customer notification details ").repeat(12), is_read: state.seen.has(id)};
  });
  if (state.arrived) items.unshift({...sample, id:sample.id, title:"New arrival", is_read:state.seen.has(sample.id)});
  if (url.pathname === "/notifications/fixture-arrival" && scenario === "offpage") return {data:null};
  if (url.pathname === "/notifications") {
    const page = Number(url.searchParams.get("page") ?? 1);
    state.listReads++;
    if (scenario === "refresh" && state.listReads === 2) return {status:422};
    if (scenario === "slow") await new Promise(resolve => setTimeout(resolve, 1800));
    if (scenario === "failed" && page === 2) return {status:422};
    return {data: items.slice((page-1)*2,page*2), meta: {current_page:page,last_page:Math.max(1,Math.ceil(items.length/2)),per_page:2,total:items.length}};
  }
  if (url.pathname === "/notifications/unread-count") return {data: {unread_count: items.filter(i => !i.is_read).length}};
  if (url.pathname === "/notifications/read-all" && req.method === "POST") {items.forEach(i => state.seen.add(i.id)); return {data:null};}
  const row = items.find(i => url.pathname === "/notifications/" + i.id + "/read");
  if (row && scenario === "slow" && req.method === "PATCH") await new Promise(resolve=>setTimeout(resolve,700));
  if (row && scenario === "missing" && req.method === "PATCH") return {status:404};
  if (row && req.method === "PATCH") {state.seen.add(row.id); return {data:null};}
  if (url.pathname === "/notification-preferences") {
    if (scenario === "badprefs") return {data:{order_status:false}};
    if (scenario === "rejectsave" && req.method === "PUT") return {status:422};
    if (req.method === "PUT") state.prefs = JSON.parse(raw).preferences;
    return {data:{preferences:state.prefs}};
  }
  return {status:404};
}
