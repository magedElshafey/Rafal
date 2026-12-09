import { randomBytes, randomUUID } from "node:crypto";
import { mockCustomer } from "../mock-customer.mjs";
import { createReturnDomain, referenceOrder, demand, fields, textValid, DomainError, canonical } from "./domain.mjs";
import { createEvidenceStore } from "./evidence.mjs";
import { createProjections } from "./projections.mjs";

export const returnStaff = [
  { id: 5, name: "Synthetic manager", email: "returns-manager@example.invalid", permissions: ["returns.manage"], warehouses: [], bank: false },
  { id: 6, name: "Synthetic warehouse", email: "returns-warehouse@example.invalid", permissions: ["returns.receive"], warehouses: [1], bank: false },
  { id: 7, name: "Synthetic finance", email: "returns-finance@example.invalid", permissions: ["orders.refund"], warehouses: [], bank: true },
  { id: 8, name: "Synthetic unassigned warehouse", email: "returns-unassigned@example.invalid", permissions: ["returns.receive"], warehouses: [], bank: false },
];

export function createReturnHttp({ now = () => Date.now(), orders, outcomes, reconcile } = {}) {
  demand(process.env.NODE_ENV !== "production", 403, "FORBIDDEN");
  const d = createReturnDomain({ now, orders: orders ?? [referenceOrder({ now: now() }), referenceOrder({ id: 10518, customer: 902, country: "AE", currency: "AED", now: now() })], outcomes, reconcile });
  const evidence = createEvidenceStore(d), p = createProjections(d), guests = new Map(), reveals = new Map();
  const financeSessionExpires = now() + 3600000;
  const legacy = new Map(); let nextLegacy = 91;
  const legacyOrder = referenceOrder({ id: 10520, now: now() });
  legacyOrder.legacy_active = true; d.ledger.set(legacyOrder.order_number, legacyOrder);
  legacy.set(nextLegacy, { id: nextLegacy++, order_id: 10520, status: "pending", reason: "changed_mind", comment: null, decision_note: null, decided_by_admin: null, decided_at: null, created_at: d.stamp(), updated_at: d.stamp() });
  let nextNote = 1001;
  function provisionGuest() {
    demand(process.env.NODE_ENV !== "production", 403, "FORBIDDEN");
    const credential = randomBytes(32).toString("base64url"), verification = `verification-${randomUUID()}`;
    const order = referenceOrder({ id: 10519, customer: 9901, now: now() }); d.ledger.set(order.order_number, order);
    guests.set(credential, { id: 9901, order: order.order_number, country: "SA", expires: now() + 3600000, verification, consumed: false, grant: null, revoked: false });
    return { credential, verification_id: verification, order_number: order.order_number, country_code: "SA" };
  }
  function actor(request, guestExchange = false) {
    const country = request.headers["x-country-code"], session = request.headers.authorization ?? "";
    const customer = mockCustomer(request);
    if (customer) return { kind: "customer", id: customer.id, session, country };
    const match = /^Bearer rafal-local-staff-(\d+)$/.exec(session), staff = returnStaff.find(s => s.id === Number(match?.[1]));
    if (staff) return { ...staff, bank: staff.bank && now() < financeSessionExpires, kind: "staff", session, country, countries: ["SA"] };
    if (match && [1, 2, 3].includes(Number(match[1]))) return { kind: "staff", id: Number(match[1]), session, country, countries: Number(match[1]) === 2 ? ["SA", "AE"] : ["SA"], permissions: [], warehouses: [], bank: false };
    const credential = request.headers["x-rafal-return-fixture-session"], guest = guests.get(credential);
    if (guest) {
      demand(!guest.revoked && guest.expires > now(), 401, "VERIFICATION_EXPIRED");
      if (!guestExchange) demand(guest.grant && Date.parse(guest.grant.expires_at) > now(), 401, "VERIFICATION_REQUIRED");
      return { kind: "guest", id: guest.id, session: credential, country, order: guest.order, guest };
    }
    throw new DomainError(401, "UNAUTHENTICATED");
  }
  function profile(id) {
    const staff = returnStaff.find(s => s.id === id);
    if (!staff) return null;
    return { admin: { id, name: staff.name, email: staff.email, roles: [], country_access: { mode: "specific", country_codes: ["SA"] } }, roles: [], permissions: staff.permissions,
      country_access: { mode: "specific", country_codes: ["SA"] }, assigned_countries: [{ code: "SA", name: { ar: "السعودية", en: "Saudi Arabia" }, currency: "SAR" }], default_country_code: "SA",
      return_access: { read_scope: staff.permissions.includes("returns.receive") ? "assigned_warehouses" : "country", warehouse_ids: staff.warehouses } };
  }
  function checkQuery(url, keys) {
    for (const key of url.searchParams.keys()) demand(keys.includes(key) && (key.endsWith("[]") || url.searchParams.getAll(key).length === 1), 400, "INVALID_REQUEST", key);
  }
  function list(rows, url) {
    const page = Number(url.searchParams.get("page") ?? 1), per = Number(url.searchParams.get("per_page") ?? 20);
    demand(Number.isSafeInteger(page) && page > 0 && Number.isSafeInteger(per) && per > 0 && per <= 100, 400, "INVALID_REQUEST", "page");
    return { ...d.success(rows.slice((page - 1) * per, page * per)), meta: { current_page: page, per_page: per, last_page: Math.max(1, Math.ceil(rows.length / per)), total: rows.length } };
  }
  function legacyMatches(record, url) {
    const date = new Date(Date.parse(record.created_at) + 10800000).toISOString().slice(0, 10);
    return (!url.searchParams.has("order_id") || Number(url.searchParams.get("order_id")) === record.order_id) &&
      (!url.searchParams.has("date_from") || date >= url.searchParams.get("date_from")) &&
      (!url.searchParams.has("date_to") || date <= url.searchParams.get("date_to"));
  }
  async function json(request) {
    demand((request.headers["content-type"] ?? "").startsWith("application/json"), 400, "INVALID_REQUEST");
    let size = 0; const chunks = [];
    for await (const chunk of request) { size += chunk.length; demand(size <= 16384, 413, "UPLOAD_TOO_LARGE"); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new DomainError(400, "INVALID_REQUEST"); }
  }
  function getReturn(o, id) { const r = d.returns.get(Number(id)); demand(r && (!o || r.order_id === o.order_id), 404, "RETURN_NOT_FOUND"); return r; }
  function legacyProjection(record, o, a, negotiated = true) {
    if (a.kind !== "staff") return { contract_kind: "legacy_return_v0", ...Object.fromEntries(["id", "status", "reason", "comment", "decision_note", "created_at", "updated_at"].map(k => [k, record[k]])), order_id: o.order_id, order_number: o.order_number, workflow_available: false };
    demand(a.permissions.some(p => ["returns.manage", "orders.refund"].includes(p)), 403, "FORBIDDEN");
    return { ...(negotiated ? { contract_kind: "legacy_return_v0", workflow_available: false, legacy_capabilities: { can_approve: record.status === "pending" && a.permissions.includes("returns.manage"), can_reject: record.status === "pending" && a.permissions.includes("returns.manage") } } : {}),
      ...Object.fromEntries(["id", "status", "reason", "comment", "decision_note", "decided_by_admin", "decided_at", "created_at", "updated_at"].map(k => [k, record[k]])),
      order: { id: o.order_id, order_number: o.order_number, status: o.fulfillment_status }, user: { id: o.customer_id, name: "Synthetic buyer", email: "buyer@example.invalid" }, reason_label: record.reason };
  }
  function send(response, result) {
    response.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    response.end(JSON.stringify({ ...result.body, ...(result.meta ? { meta: result.meta } : {}) }));
  }
  function enforceFinalRead(o, r, a, body) {
    if (a.permissions.includes("orders.refund")) return;
    const defaults = r.lines.filter(l => l.receipt).map(l => ({ order_line_id: l.order_line_id, exclusions: l.exclusions ?? (l.receipt.nonmatching_quantity ? [{ receipt_condition: "nonmatching", quantity: l.receipt.nonmatching_quantity, reason_code: "nonmatching", reason_text: null }] : []) }));
    demand(canonical([...body.lines].sort((x, y) => x.order_line_id - y.order_line_id)) === canonical(defaults.sort((x, y) => x.order_line_id - y.order_line_id)), 403, "FORBIDDEN");
  }
  async function handle(request, url, response) {
    const path = url.pathname, method = request.method;
    if (path === "/orders/lookup" && request.headers["x-rafal-return-fixture-session"]) {
      try {
        const a = actor(request, true); demand(a.kind === "guest", 401, "VERIFICATION_REQUIRED");
        demand(method === "POST" && (request.headers["content-type"] ?? "").startsWith("multipart/form-data"), 400, "INVALID_REQUEST");
        const chunks = []; let length = 0;
        for await (const chunk of request) { length += chunk.length; demand(length <= 16384, 413, "UPLOAD_TOO_LARGE"); chunks.push(chunk); }
        const form = await new Response(Buffer.concat(chunks), { headers: { "Content-Type": request.headers["content-type"] } }).formData();
        demand(form.get("order_number") === a.order && form.get("email") === "guest-return@example.invalid", 404, "ORDER_NOT_FOUND");
        const order = d.ledger.get(a.order); d.authorize(order, a, "customer");
        send(response, d.success({ ...p.order(order), return_verification_id: a.guest.verification }));
      } catch (error) { send(response, d.errorResult(error instanceof DomainError ? error : new DomainError(400, "INVALID_REQUEST"))); }
      return true;
    }
    const customerPath = /^\/orders\/([^/]+)\/(return-context|returns|return-evidence|return-access-grants|return-request)(?:\/(\d+|quote))?(?:\/(cancel|content))?$/.exec(path);
    const staffPath = /^\/dashboard\/return-requests(?:\/(\d+))?(?:\/(quote|review|receipt|refund|close-without-refund|bank-details|approve|reject))?(?:\/refund-attempts\/(\d+)\/reconcile)?$/.exec(path);
    // Reconciliation has its own unambiguous pattern.
    const reconcilePath = /^\/dashboard\/return-requests\/(\d+)\/refund-attempts\/(\d+)\/reconcile$/.exec(path);
    const notePath = /^\/dashboard\/orders\/(\d+)\/return-parcel-notes$/.exec(path);
    const orderPath = /^\/(dashboard\/)?orders\/([^/]+)$/.exec(path);
    const historicalOrder = orderPath && [...d.ledger.values()].find(o => orderPath[1] ? String(o.order_id) === orderPath[2] : o.order_number === decodeURIComponent(orderPath[2]));
    const staffProfile = path === "/dashboard/auth/profile" && /^Bearer rafal-local-staff-[5-8]$/.test(request.headers.authorization ?? "");
    if (!customerPath && !staffPath && !reconcilePath && !notePath && !historicalOrder && !staffProfile) return false;
    let o, r, authorized = false;
    try {
      const a = actor(request, customerPath?.[2] === "return-access-grants"), uuid = request.headers["idempotency-key"];
      if (staffProfile) { send(response, d.success(profile(a.id))); return true; }
      if (historicalOrder) { o = historicalOrder; d.authorize(o, a); authorized = true; checkQuery(url, []); demand(method === "GET", 409, "INVALID_TRANSITION"); send(response, d.success(p.order(o, !!orderPath[1]))); return true; }
      if (customerPath) {
        o = d.ledger.get(decodeURIComponent(customerPath[1])); d.authorize(o, a); authorized = true; d.expire(o);
        const operation = customerPath[2], id = customerPath[3], action = customerPath[4];
        checkQuery(url, operation === "returns" && !id ? ["page", "per_page"] : []);
        if (operation !== "return-evidence") d.authorize(o, a, "customer");
        if (operation === "return-context" && method === "GET" && !id) send(response, d.success(p.context(o)));
        else if (operation === "returns" && method === "GET") {
          if (id && legacy.get(Number(id))?.order_id === o.order_id) send(response, d.success(legacyProjection(legacy.get(Number(id)), o, a)));
          else if (id) { r = getReturn(o, id); send(response, d.success(p.detail(o, r, a))); }
          else send(response, list([...d.records(o).map(r => p.summary(o, r, a)), ...[...legacy.values()].filter(l => l.order_id === o.order_id).map(l => legacyProjection(l, o, a))]
            .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at) || y.id - x.id), url));
        } else if (operation === "returns" && method === "POST") {
          const body = await json(request);
          if (id === "quote") {
            fields(body, ["expected_order_version", "lines"]); d.versions(o, null, body);
            send(response, d.success(d.quote(o, null, a, body, "customer")));
          } else if (!id) send(response, d.create(o, a, body, uuid, (l, i, purpose) => evidence.validate(o, a, null, l, i, purpose), r => evidence.attach(r)));
          else if (action === "cancel") { r = getReturn(o, id); send(response, d.cancel(o, r, a, body, uuid)); }
          else throw new DomainError(400, "INVALID_REQUEST");
        } else if (operation === "return-evidence") {
          if (!id && method === "POST") send(response, await evidence.upload(request, o, a));
          else if (id && method === "DELETE" && !action) send(response, evidence.remove(Number(id), o, a, uuid));
          else if (id && method === "GET") {
            const file = evidence.read(Number(id), o, a);
            if (action === "content") {
              response.writeHead(200, { "Content-Type": file.media_type, "Content-Length": file.size_bytes, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
                "Content-Disposition": `${file.preview_supported ? "inline" : "attachment"}; filename="evidence-${file.id}.${file.media_type.split("/")[1]}"` }); response.end(file.bytes);
            } else send(response, d.success(evidence.metadata(file)));
          } else throw new DomainError(400, "INVALID_REQUEST");
        } else if (operation === "return-access-grants" && method === "POST") {
          demand(a.kind === "guest", 401, "VERIFICATION_REQUIRED"); const body = await json(request);
          if (a.guest.grant) demand(Date.parse(a.guest.grant.expires_at) > now(), 401, "VERIFICATION_EXPIRED");
          send(response, d.command(o, null, a, "grant", uuid, body, "customer", () => {
            fields(body, ["verification_id"]);
            demand(!a.guest.consumed && body.verification_id === a.guest.verification, 401, "VERIFICATION_REQUIRED");
            a.guest.consumed = true; a.guest.grant = { grant_id: `grant-${randomUUID()}`, order_number: o.order_number, country_code: o.country_code,
              scope: ["returns.read", "returns.create", "returns.cancel", "return_evidence.write"], expires_at: new Date(Math.min(now() + 1800000, a.guest.expires)).toISOString() };
            return d.success(a.guest.grant, 201);
          }));
        } else if (operation === "return-request") {
          const old = [...legacy.values()].find(l => l.order_id === o.order_id);
          if (method === "GET" && old) {
            const safe = legacyProjection(old, o, a);
            // Existing singular customer shape, without staff identity or new line fields.
            send(response, d.success({ id: safe.id, order_id: o.order_id, order_number: o.order_number, status: old.status, reason: old.reason, comment: old.comment, decision_note: old.decision_note, decided_by_admin_id: null, decided_at: old.decided_at, created_at: old.created_at, updated_at: old.updated_at }));
          } else if (method === "POST") {
            const body = await json(request); fields(body, ["reason"]);
            demand(["damaged", "wrong_item", "not_as_described", "changed_mind", "other"].includes(body.reason), 422, "INVALID_RETURN_REASON", "reason");
            demand(!o.legacy_active && !d.records(o).some(r => ["requested", "approved", "partially_approved", "received"].includes(r.status)), 409, "OPEN_RETURN_EXISTS");
            demand(!d.records(o).length, 409, "LEGACY_WORKFLOW_UNSUPPORTED");
            const record = { id: nextLegacy++, order_id: o.order_id, status: "pending", reason: body.reason, comment: null, decision_note: null, decided_by_admin: null, decided_at: null, created_at: d.stamp(), updated_at: d.stamp() };
            legacy.set(record.id, record); o.legacy_active = true; o.order_version++;
            send(response, d.success({ id: record.id, order_id: o.order_id, order_number: o.order_number, status: record.status, reason: record.reason, comment: null, decision_note: null, decided_by_admin_id: null, decided_at: null, created_at: record.created_at, updated_at: record.updated_at }, 201));
          } else throw new DomainError(409, "LEGACY_WORKFLOW_UNSUPPORTED");
        }
        else throw new DomainError(400, "INVALID_REQUEST");
        return true;
      }
      demand(a.kind === "staff", 403, "FORBIDDEN");
      if (staffPath && !staffPath[1]) {
        demand(a.permissions.some(permission => ["returns.manage", "returns.receive", "orders.refund"].includes(permission)), 403, "FORBIDDEN");
        demand(method === "GET", 400, "INVALID_REQUEST");
        checkQuery(url, ["contract", "page", "per_page", "status[]", "order_id", "warehouse_id", "date_from", "date_to", "sort_by", "sort_dir", "view", "q"]);
        const contract = url.searchParams.get("contract");
        demand(contract === null || contract === "partial_returns_v1", 400, "INVALID_REQUEST", "contract");
        const expected = url.searchParams.get("view") === "expected";
        demand(!url.searchParams.has("view") || expected, 400, "INVALID_REQUEST", "view");
        for (const field of ["date_from", "date_to"]) if (url.searchParams.has(field)) {
          const value = url.searchParams.get(field);
          demand(/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 400, "INVALID_REQUEST", field);
        }
        demand(!url.searchParams.has("date_from") || !url.searchParams.has("date_to") || url.searchParams.get("date_from") <= url.searchParams.get("date_to"), 400, "INVALID_REQUEST", "date_to");
        demand(!url.searchParams.has("order_id") || /^[1-9]\d*$/.test(url.searchParams.get("order_id")), 400, "INVALID_REQUEST", "order_id");
        demand(!url.searchParams.has("sort_by") || ["created_at", "status"].includes(url.searchParams.get("sort_by")), 400, "INVALID_REQUEST", "sort_by");
        demand(!url.searchParams.has("sort_dir") || ["asc", "desc"].includes(url.searchParams.get("sort_dir")), 400, "INVALID_REQUEST", "sort_dir");
        if (!contract) {
          demand(a.permissions.some(p => ["returns.manage", "orders.refund"].includes(p)) && a.countries.includes(a.country), 403, "FORBIDDEN");
          const rows = [...legacy.values()].flatMap(record => { const order = [...d.ledger.values()].find(o => o.order_id === record.order_id); return order.country_code === a.country && legacyMatches(record, url) ? [legacyProjection(record, order, a, false)] : []; });
          const sort = url.searchParams.get("sort_by") ?? "created_at";
          rows.sort((x, y) => (String(x[sort]).localeCompare(String(y[sort])) || x.id - y.id) * (url.searchParams.get("sort_dir") === "desc" ? -1 : 1));
          send(response, list(rows, url)); return true;
        }
        if (expected) demand(a.permissions.includes("returns.receive") && a.warehouses.includes(Number(url.searchParams.get("warehouse_id"))), 403, "WAREHOUSE_SCOPE_VIOLATION");
        demand(a.countries.includes(a.country), 403, "FORBIDDEN");
        if (p.warehouseOnly(a) && url.searchParams.has("warehouse_id")) demand(a.warehouses.includes(Number(url.searchParams.get("warehouse_id"))), 403, "WAREHOUSE_SCOPE_VIOLATION");
        const statuses = url.searchParams.getAll("status[]");
        demand(statuses.every(s => ["requested", "approved", "partially_approved", "received", "refunded", "rejected", "cancelled"].includes(s)), 400, "INVALID_REQUEST", "status[]");
        for (const field of ["order_id", "warehouse_id"]) if (url.searchParams.has(field)) demand(/^[1-9]\d*$/.test(url.searchParams.get(field)), 400, "INVALID_REQUEST", field);
        for (const field of ["date_from", "date_to"]) if (url.searchParams.has(field)) demand(/^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get(field)) && Number.isFinite(Date.parse(url.searchParams.get(field))), 400, "INVALID_REQUEST", field);
        const sort = url.searchParams.get("sort_by") ?? "created_at", direction = url.searchParams.get("sort_dir") ?? "asc";
        demand(["created_at", "status"].includes(sort) && ["asc", "desc"].includes(direction), 400, "INVALID_REQUEST");
        const q = url.searchParams.get("q"); demand(!q || expected && q.length <= 100, 400, "INVALID_REQUEST", "q");
        const rows = [];
        for (const order of d.ledger.values()) {
          if (order.country_code !== a.country || p.warehouseOnly(a) && !a.warehouses.includes(order.original_warehouse_id)) continue;
          d.expire(order);
          for (const record of d.records(order)) {
            const date = new Date(Date.parse(record.created_at) + 10800000).toISOString().slice(0, 10);
            if (statuses.length && !statuses.includes(record.status) || expected && !["approved", "partially_approved"].includes(record.status) ||
                url.searchParams.has("order_id") && Number(url.searchParams.get("order_id")) !== order.order_id ||
                url.searchParams.has("warehouse_id") && Number(url.searchParams.get("warehouse_id")) !== order.original_warehouse_id ||
                url.searchParams.has("date_from") && date < url.searchParams.get("date_from") || url.searchParams.has("date_to") && date > url.searchParams.get("date_to") ||
                q && !`${record.reference} ${record.order_number}`.includes(q) && q !== "+966501234567") continue;
            rows.push(p.summary(order, record, a, expected || p.warehouseOnly(a)));
          }
        }
        if (!expected && !p.warehouseOnly(a)) for (const record of legacy.values()) {
          const order = [...d.ledger.values()].find(o => o.order_id === record.order_id);
          if (order.country_code === a.country && !statuses.length && legacyMatches(record, url) && !url.searchParams.has("warehouse_id")) rows.push(legacyProjection(record, order, a));
        }
        rows.sort((x, y) => (String((d.returns.get(x.id) ?? x)[sort] ?? "").localeCompare(String((d.returns.get(y.id) ?? y)[sort] ?? "")) || x.id - y.id) * (direction === "asc" ? 1 : -1));
        send(response, list(rows, url)); return true;
      }
      if (notePath) {
        o = [...d.ledger.values()].find(o => o.order_id === Number(notePath[1])); d.authorize(o, a); authorized = true; checkQuery(url, []);
        demand(method === "POST", 400, "INVALID_REQUEST"); const body = await json(request);
        const permission = a.permissions.includes("returns.manage") ? "returns.manage" : "returns.receive";
        send(response, d.command(o, null, a, "parcel-note", uuid, body, permission, () => {
          fields(body, ["return_id", "kind", "text"]); r = getReturn(o, body.return_id);
          demand(["unapproved_parcel", "late_parcel"].includes(body.kind) && textValid(body.text, 500, true) && (body.kind !== "late_parcel" || r.status === "cancelled"), 422, "INVALID_REQUEST");
          const note = { id: nextNote++, order_id: o.order_id, return_id: r.id, kind: body.kind, text: body.text, created_at: d.stamp() };
          (o.parcel_notes ??= []).push(note); return d.success(note, 201);
        })); return true;
      }
      const legacyRecord = legacy.get(Number(reconcilePath?.[1] ?? staffPath[1]));
      if (legacyRecord) {
        o = [...d.ledger.values()].find(o => o.order_id === legacyRecord.order_id); d.authorize(o, a); authorized = true;
        const action = staffPath?.[2];
        if (!action && !reconcilePath && method === "GET") { checkQuery(url, ["contract"]); demand(!url.searchParams.has("contract") || url.searchParams.get("contract") === "partial_returns_v1", 400, "INVALID_REQUEST", "contract"); send(response, d.success(legacyProjection(legacyRecord, o, a, url.searchParams.get("contract") === "partial_returns_v1"))); }
        else if (["approve", "reject"].includes(action) && method === "POST") {
          d.authorize(o, a, "returns.manage"); demand(legacyRecord.status === "pending", 409, "INVALID_TRANSITION");
          const body = await json(request); fields(body, ["decision_note"]); demand(textValid(body.decision_note, 250, action === "reject"), 400, "INVALID_REQUEST", "decision_note");
          // Body I/O yields authority: recheck immediately before the synchronous commit.
          d.authorize(o, actor(request), "returns.manage");
          demand(legacyRecord.status === "pending", 409, "INVALID_TRANSITION");
          legacyRecord.status = action === "approve" ? "approved" : "rejected"; legacyRecord.decision_note = body.decision_note;
          legacyRecord.decided_at = legacyRecord.updated_at = d.stamp(); legacyRecord.decided_by_admin = { id: a.id, name: a.name, email: a.email };
          o.legacy_active = action === "approve"; o.order_version++;
          send(response, d.success(legacyProjection(legacyRecord, o, a, false)));
        } else throw new DomainError(409, "LEGACY_WORKFLOW_UNSUPPORTED");
        return true;
      }
      r = getReturn(null, reconcilePath?.[1] ?? staffPath[1]); o = d.ledger.get(r.order_number); d.authorize(o, a); authorized = true; d.expire(o);
      const action = reconcilePath ? "reconcile" : staffPath[2];
      checkQuery(url, action === "bank-details" ? ["purpose"] : !action ? ["contract"] : []);
      if (!action && method === "GET") {
        demand(url.searchParams.get("contract") === "partial_returns_v1", 409, "LEGACY_WORKFLOW_UNSUPPORTED"); send(response, d.success(p.detail(o, r, a))); return true;
      }
      if (["approve", "reject"].includes(action)) throw new DomainError(409, "LEGACY_WORKFLOW_UNSUPPORTED");
      if (action === "bank-details" && method === "GET") {
        demand(url.searchParams.get("purpose") === "refund_transfer", 400, "INVALID_REQUEST", "purpose");
        demand(r.method.kind === "bank_transfer" && r.status === "received", 409, "INVALID_TRANSITION");
        demand(p.capabilities(o, r, a).can_view_bank_details, 403, "BANK_DETAILS_ACCESS_DENIED");
        const expires = now() + 300000; reveals.set(`${a.session}:${r.id}:${r.destination_revision}`, expires);
        r.audit.push({ action: "bank_details_revealed", actor_id: a.id, occurred_at: d.stamp() });
        send(response, d.success({ return_id: r.id, ...r.bank_details, expires_at: new Date(expires).toISOString() })); return true;
      }
      demand(method === "POST", 400, "INVALID_REQUEST"); const body = await json(request);
      if (action === "quote") {
        fields(body, ["stage", "expected_order_version", "expected_return_version", "lines"]);
        demand(["review", "final"].includes(body.stage), 400, "INVALID_REQUEST", "stage");
        d.authorize(o, a, body.stage === "review" ? "returns.manage" : "read"); d.versions(o, r, body);
        if (body.stage === "final") enforceFinalRead(o, r, a, body);
        const q = d.quote(o, r, a, body, body.stage);
        if (p.warehouseOnly(a)) q.method = { kind: q.method.kind, provider_label: null, masked_destination: null };
        if (a.permissions.includes("orders.refund") && body.stage === "final" && r.bank_details) q.account_holder_display = r.bank_details.account_holder;
        send(response, d.success(q));
      } else if (action === "review") send(response, d.review(o, r, a, body, uuid));
      else if (action === "receipt") send(response, d.receipt(o, r, a, body, uuid, (l, i, purpose) => evidence.validate(o, a, r, l, i, purpose), record => evidence.attach(record, true)));
      else if (["refund", "close-without-refund"].includes(action)) send(response, d.refund(o, r, a, body, uuid, action === "close-without-refund", () => {
        demand(a.bank && (reveals.get(`${a.session}:${r.id}:${r.destination_revision}`) ?? 0) > now(), 403, "BANK_DETAILS_ACCESS_DENIED");
        fields(body.transfer_record, ["reference", "transferred_on"], "transfer_record");
        demand(textValid(body.transfer_record.reference, 100, true) && /^\d{4}-\d{2}-\d{2}$/.test(body.transfer_record.transferred_on) && Number.isFinite(Date.parse(body.transfer_record.transferred_on)) && new Date(body.transfer_record.transferred_on).toISOString().slice(0, 10) === body.transfer_record.transferred_on && body.transfer_record.transferred_on <= d.stamp().slice(0, 10), 422, "INVALID_TRANSFER_RECORD", "transfer_record");
      }));
      else if (action === "reconcile") send(response, d.reconcileAttempt(o, r, a, body, uuid, Number(reconcilePath[2])));
      else throw new DomainError(400, "INVALID_REQUEST");
    } catch (error) {
      if (error instanceof DomainError || error.code === "HISTORICAL_FINANCIAL_DATA_UNAVAILABLE" || error.code === "INVALID_QUANTITY") send(response, d.errorResult(error, authorized ? o : null, authorized ? r : null));
      else send(response, d.errorResult(new DomainError(400, "INVALID_REQUEST"), authorized ? o : null, authorized ? r : null));
    }
    return true;
  }
  function orderList(request, url, original, meta) {
    if (!["/orders", "/dashboard/orders"].includes(url.pathname) || request.method !== "GET" || !Array.isArray(original)) return { data: original, meta };
    let a; try { a = actor(request); } catch { return { data: original, meta }; }
    const dashboard = url.pathname.startsWith("/dashboard");
    if (dashboard && (!a.permissions?.some(p => ["returns.manage", "orders.refund"].includes(p)))) return { data: original, meta };
    const additions = [...d.ledger.values()].filter(o => o.country_code === a.country && (dashboard || o.customer_id === a.id) &&
      (!url.searchParams.has("country_code") || url.searchParams.get("country_code") === o.country_code) &&
      (!url.searchParams.has("status") || url.searchParams.get("status") === p.order(o, dashboard).status) &&
      (!url.searchParams.has("status[]") || url.searchParams.getAll("status[]").includes("completed")) &&
      (!url.searchParams.has("warehouse_id") || Number(url.searchParams.get("warehouse_id")) === o.original_warehouse_id) &&
      (!url.searchParams.has("payment_status") || url.searchParams.get("payment_status") === "paid") &&
      (!url.searchParams.has("is_gift") || url.searchParams.get("is_gift") === "0")).map(o => ({ ...p.order(o, dashboard), status_label: "Completed", total: o.paid_total, currency: o.currency, items_count: o.lines.length, first_item: { name: o.lines[0].name, image_url: null } }));
    const all = [...original, ...additions], page = Number(url.searchParams.get("page") ?? 1), perPage = meta?.per_page ?? 15;
    return { data: all.slice((page - 1) * perPage, page * perPage), meta: meta ? { ...meta, current_page: page, total: all.length, last_page: Math.max(1, Math.ceil(all.length / perPage)) } : undefined };
  }
  return { domain: d, evidence, projections: p, handle, profile, provisionGuest, orderList,
    revokeGuest: credential => { const guest = guests.get(credential); if (guest) guest.revoked = true; },
    actor, send };
}
