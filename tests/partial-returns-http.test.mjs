import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import test from "node:test";
import { createReturnHttp } from "../scripts/partial-returns/http.mjs";
import { referenceOrder } from "../scripts/partial-returns/domain.mjs";

async function harness(t, options = {}) {
  const service = createReturnHttp(options);
  const server = createServer(async (req, res) => {
    if (!await service.handle(req, new URL(req.url, "http://127.0.0.1"), res)) { res.writeHead(404); res.end(); }
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, { actor = "customer-901", body, method = body ? "POST" : "GET", key = randomUUID(), country = "SA", headers = {} } = {}) {
    const response = await fetch(base + path, { method, headers: { Authorization: `Bearer rafal-local-${actor}`, "X-Country-Code": country, "Accept-Language": "en", "Idempotency-Key": key,
      ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...headers }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    return { status: response.status, headers: response.headers, body: response.headers.get("content-type")?.includes("json") ? await response.json() : Buffer.from(await response.arrayBuffer()) };
  }
  const context = async () => (await request("/orders/RF-10517/return-context")).body.data;
  async function detail(id) { return (await request(`/orders/RF-10517/returns/${id}`)).body.data; }
  const versions = r => ({ expected_order_version: r.order_version, expected_return_version: r.version });
  async function create(quantity = 2) {
    const c = await context(), lines = [{ order_line_id: 101, quantity, reason_code: "no_longer_needed" }];
    const q = await request("/orders/RF-10517/returns/quote", { body: { expected_order_version: c.order_version, lines } });
    assert.equal(q.status, 200, JSON.stringify(q.body));
    const body = { expected_order_version: c.order_version, quote_token: q.body.data.quote_token, lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })), bank_details: null };
    const result = await request("/orders/RF-10517/returns", { body }); assert.equal(result.status, 201, JSON.stringify(result.body));
    return detail(result.body.data.return_id);
  }
  async function approve(r, quantity = r.lines[0].requested_quantity) {
    const result = await request(`/dashboard/return-requests/${r.id}/review`, { actor: "staff-5", body: { ...versions(r), lines: [{ order_line_id: 101, approved_quantity: quantity,
      rejection_reason: quantity < r.lines[0].requested_quantity ? "Synthetic reason" : null, rafal_fault: false }], instructions: "Synthetic return instructions" } });
    assert.equal(result.status, 200, JSON.stringify(result.body)); return detail(r.id);
  }
  async function receive(r, quantity = r.lines[0].approved_quantity) {
    const result = await request(`/dashboard/return-requests/${r.id}/receipt`, { actor: "staff-6", body: { ...versions(r), lines: [{ order_line_id: 101, sellable_quantity: quantity, damaged_quantity: 0, nonmatching_quantity: 0, evidence: [] }], note: null } });
    assert.equal(result.status, 200, JSON.stringify(result.body)); return detail(r.id);
  }
  async function refundBody(r, exclusions = []) {
    const body = { stage: "final", ...versions(r), lines: [{ order_line_id: 101, exclusions }] };
    const q = await request(`/dashboard/return-requests/${r.id}/quote`, { actor: "staff-7", body });
    assert.equal(q.status, 200, JSON.stringify(q.body));
    delete body.stage; return { ...body, quote_token: q.body.data.quote_token, transfer_record: null };
  }
  return { service, request, context, detail, versions, create, approve, receive, refundBody };
}
test("HTTP customer/staff share one ledger through partial approval, shortage, settlement and sequential return", async t => {
  const h = await harness(t); let r = await h.create(4); r = await h.approve(r, 3); r = await h.receive(r, 2);
  const body = await h.refundBody(r), key = randomUUID();
  const result = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body, key });
  assert.equal(result.status, 200); assert.equal(result.body.data.status, "refunded");
  assert.deepEqual((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body, key })).body, result.body);
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: { ...body, transfer_record: {} }, key })).body.code, "IDEMPOTENCY_CONFLICT");
  assert.equal((await h.context()).lines[0].quantities.available_quantity, 2);
  const order = await h.request("/dashboard/orders/10517", { actor: "staff-5" });
  assert.equal(order.body.data.money.total, "700.00"); assert.equal(order.body.data.return_summary.refunded_total, "162.00");
  assert.equal((await h.create(2)).reference, "RF-10517-R2");
});
test("HTTP quote tampering, stale versions, open invariant, cancellation and exact permissions", async t => {
  const h = await harness(t), r = await h.create();
  const invalid = await h.request("/orders/RF-10517/returns/quote", { body: { expected_order_version: r.order_version, lines: [{ order_line_id: 101, quantity: 1, reason_code: "no_longer_needed" }] } });
  assert.equal(invalid.body.code, "OPEN_RETURN_EXISTS");
  for (const actor of ["staff-1", "customer-901"]) assert.equal((await h.request(`/dashboard/return-requests/${r.id}/review`, { actor, body: {} })).status, 403);
  assert.equal((await h.request(`/orders/RF-10517/returns/${r.id}`, { actor: "customer-902" })).status, 404);
  assert.equal((await h.request(`/orders/RF-10517/returns/${r.id}`, { country: "AE" })).status, 404);
  const cancelled = await h.request(`/orders/RF-10517/returns/${r.id}/cancel`, { body: h.versions(r) });
  assert.equal(cancelled.status, 200); assert.equal((await h.context()).lines[0].quantities.available_quantity, 5);
  const second = await h.create(); const approved = await h.approve(second);
  assert.equal((await h.request(`/orders/RF-10517/returns/${second.id}/cancel`, { body: h.versions(second) })).body.code, "INVALID_TRANSITION");
  const received = await h.receive(approved), body = await h.refundBody(received);
  body.quote_token = body.quote_token.slice(0, -1) + (body.quote_token.endsWith("A") ? "B" : "A");
  assert.equal((await h.request(`/dashboard/return-requests/${r.id + 1}/refund`, { actor: "staff-7", body })).body.code, "INVALID_QUOTE");
});
test("warehouse assignment and read projections conceal customer, banking, attempts and private data", async t => {
  const h = await harness(t), r = await h.approve(await h.create());
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}?contract=partial_returns_v1`, { actor: "staff-8" })).body.code, "WAREHOUSE_SCOPE_VIOLATION");
  const w = await h.request(`/dashboard/return-requests/${r.id}?contract=partial_returns_v1`, { actor: "staff-6" });
  for (const key of ["customer", "bank_details", "attempts", "audit", "submission_estimate", "method"]) assert.equal(w.body.data[key], undefined);
  assert.equal(w.body.data.projection, "warehouse");
  const profile = await h.request("/dashboard/auth/profile", { actor: "staff-6" }); assert.deepEqual(profile.body.data.return_access.warehouse_ids, [1]);
  const expected = await h.request("/dashboard/return-requests?contract=partial_returns_v1&view=expected&warehouse_id=1", { actor: "staff-6" });
  assert.equal(expected.body.data.length, 1); assert.equal(expected.body.data[0].projection, "warehouse");
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/approve`, { actor: "staff-5", body: {} })).body.code, "LEGACY_WORKFLOW_UNSUPPORTED");
  assert.equal((await h.request("/orders/RF-10517/return-request")).body.code, "LEGACY_WORKFLOW_UNSUPPORTED");
});
function pngForm(extra = {}) {
  const form = new FormData(); form.set("order_line_id", "101"); form.set("purpose", "customer_request");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  form.set("file", new Blob([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])], { type: "image/png" }), "synthetic.png"); return form;
}
test("bounded evidence ownership, signature, attachment limits, replay and immutable attachments", async t => {
  const h = await harness(t), key = randomUUID(), body = pngForm();
  const first = await h.request("/orders/RF-10517/return-evidence", { body, key }); assert.equal(first.status, 201);
  assert.deepEqual((await h.request("/orders/RF-10517/return-evidence", { body, key })).body, first.body);
  const id = first.body.data.id;
  assert.equal((await h.request(`/orders/RF-10517/return-evidence/${id}`, { actor: "staff-5" })).status, 404);
  assert.equal((await h.request(`/orders/RF-10517/return-evidence/${id}/content`, { actor: "customer-902" })).status, 404);
  const content = await h.request(`/orders/RF-10517/return-evidence/${id}/content`);
  assert.equal(content.body.length, 9); assert.equal(content.headers.get("cache-control"), "private, no-store");
  for (let i = 0; i < 3; i++) assert.equal((await h.request("/orders/RF-10517/return-evidence", { body: pngForm() })).status, 201);
  assert.equal((await h.request("/orders/RF-10517/return-evidence", { body: pngForm() })).status, 422);
  const invalid = pngForm(); invalid.set("file", new Blob(["not-an-image"], { type: "image/png" }), "fake.png");
  assert.equal((await h.request("/orders/RF-10517/return-evidence", { body: invalid })).status, 415);
  const oversized = pngForm(); oversized.set("file", new Blob([Buffer.alloc(5000001)], { type: "image/png" }), "large.png");
  assert.equal((await h.request("/orders/RF-10517/return-evidence", { body: oversized })).status, 413);
  const c = await h.context(), lines = [{ order_line_id: 101, quantity: 1, reason_code: "damaged" }];
  const q = await h.request("/orders/RF-10517/returns/quote", { body: { expected_order_version: c.order_version, lines } });
  assert.equal((await h.request("/orders/RF-10517/returns", { body: { expected_order_version: c.order_version, quote_token: q.body.data.quote_token, bank_details: null, lines: [{ ...lines[0], note: null, evidence_ids: [id] }] } })).status, 201);
  assert.equal((await h.request(`/orders/RF-10517/return-evidence/${id}`, { actor: "staff-5" })).status, 200);
  assert.equal((await h.request(`/orders/RF-10517/return-evidence/${id}`, { method: "DELETE" })).body.code, "EVIDENCE_ALREADY_ATTACHED");
});
test("protected guest proof exchange, same-key replay, wrong scope, expiry and revocation", async t => {
  let clock = Date.now(); const h = await harness(t, { now: () => clock }), fixture = h.service.provisionGuest();
  const headers = { Authorization: "", "X-Rafal-Return-Fixture-Session": fixture.credential };
  const path = `/orders/${fixture.order_number}`;
  assert.equal((await h.request(`${path}/return-context`, { headers })).status, 401);
  const body = { verification_id: fixture.verification_id }, key = randomUUID();
  const grant = await h.request(`${path}/return-access-grants`, { headers, body, key }); assert.equal(grant.status, 201);
  assert.deepEqual((await h.request(`${path}/return-access-grants`, { headers, body, key })).body, grant.body);
  assert.equal((await h.request(`${path}/return-context`, { headers })).status, 200);
  assert.equal((await h.request("/orders/RF-10517/return-context", { headers })).status, 404);
  assert.equal((await h.request(`${path}/return-context`, { headers, country: "AE" })).status, 404);
  assert.equal((await h.request(`${path}/return-context`, { headers: { ...headers, "X-Rafal-Return-Fixture-Session": "guessed" } })).status, 401);
  clock += 1800000;
  assert.equal((await h.request(`${path}/return-access-grants`, { headers, body, key })).status, 401);
  h.service.revokeGuest(fixture.credential);
  assert.equal((await h.request(`${path}/return-context`, { headers })).status, 401);
});
test("unknown HTTP refund reconciles once; cap rejection is replayable without attempt or duplicate alert", async t => {
  const h = await harness(t, { outcomes: () => "unknown" }); let r = await h.receive(await h.approve(await h.create()));
  const first = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: await h.refundBody(r) }); assert.equal(first.status, 202);
  r = await h.detail(r.id);
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: await h.refundBody(r) })).body.code, "REFUND_RECONCILIATION_REQUIRED");
  const resolved = await h.request(`/dashboard/return-requests/${r.id}/refund-attempts/${first.body.data.attempt_id}/reconcile`, { actor: "staff-7", body: h.versions(r) });
  assert.equal(resolved.status, 200); assert.equal(resolved.body.data.status, "refunded");
  r = await h.receive(await h.approve(await h.create()));
  h.service.domain.ledger.get("RF-10517").paid_total = "200.00";
  const body = await h.refundBody(r), key = randomUUID();
  for (let i = 0; i < 2; i++) assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body, key })).body.code, "FINANCIAL_CAP_EXCEEDED");
  assert.equal(h.service.domain.effects.filter(e => e.code === "FINANCIAL_CAP_EXCEEDED").length, 1);
  assert.equal(h.service.domain.returns.get(r.id).attempts.length, 0);
});
test("actual existing standalone mock serves new endpoints and refuses production startup", async t => {
  const child = spawn(process.execPath, ["scripts/storefront-mock.mjs"], { env: { ...process.env, NODE_ENV: "development", RAFAL_MOCK_PORT: "0" }, stdio: ["ignore", "pipe", "pipe", "ipc"] });
  t.after(() => child.kill());
  const base = await new Promise((resolve, reject) => { child.stdout.on("data", chunk => { const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/); if (match) resolve(match[0]); }); child.on("error", reject); child.on("exit", code => reject(new Error(`Mock exited ${code}`))); });
  const response = await fetch(`${base}/orders/RF-10517/return-context`, { headers: { Authorization: "Bearer rafal-local-customer-901", "X-Country-Code": "SA" } });
  assert.equal(response.status, 200); assert.equal((await response.json()).data.paid_total, "700.00");
  child.send({ type: "provision-return-guest" }); const [fixture] = await once(child, "message"); assert.equal(fixture.type, "return-guest"); assert.equal(fixture.credential.length, 43);
});

test("nonmatching receipt requires bound warehouse evidence and condition exclusions; all-excluded closure", async t => {
  const h = await harness(t), r = await h.approve(await h.create(1));
  const form = pngForm({ purpose: "warehouse_receipt", return_id: String(r.id), condition: "nonmatching" });
  const upload = await h.request("/orders/RF-10517/return-evidence", { actor: "staff-6", body: form }); assert.equal(upload.status, 201);
  const receipt = { ...h.versions(r), lines: [{ order_line_id: 101, sellable_quantity: 0, damaged_quantity: 0, nonmatching_quantity: 1, evidence: [{ condition: "nonmatching", evidence_ids: [upload.body.data.id], note: "Synthetic nonmatching item" }] }], note: null };
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/receipt`, { actor: "staff-6", body: receipt })).status, 200);
  const received = await h.detail(r.id);
  assert.equal((await h.request(`/orders/RF-10517/return-evidence/${upload.body.data.id}`)).status, 404);
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/quote`, { actor: "staff-7", body: { ...h.versions(received), stage: "final", lines: [{ order_line_id: 101, exclusions: [] }] } })).body.code, "EXCLUSION_REASON_REQUIRED");
  const body = await h.refundBody(received, [{ receipt_condition: "nonmatching", quantity: 1, reason_code: "nonmatching", reason_text: null }]); delete body.transfer_record;
  const key = randomUUID();
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/close-without-refund`, { actor: "staff-7", body, key })).body.data.status, "rejected");
  assert.equal((await h.context()).lines[0].quantities.available_quantity, 4);
  assert.equal(h.service.domain.effects.filter(e => e.kind === "odoo_return_receipt")[0].lines[0].sellable_quantity, 0);
});

test("zero-value nonexcluded units remain Received and cannot use all-excluded closure", async t => {
  const o = referenceOrder(); o.lines = [{ ...o.lines[0], purchased_quantity: 4, delivered_quantity: 4, unit_price: "0.01", allocated_discount: "0.02", paid_line_amount: "0.02" }];
  o.fees.shipping.amount = "0.00"; o.paid_total = "0.02";
  // Use real commands for prior successes, including their retained allocations.
  const h = await harness(t, { orders: [o] });
  for (let i = 0; i < 2; i++) { const r = await h.receive(await h.approve(await h.create(1))); assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: await h.refundBody(r) })).status, 200); }
  const r = await h.receive(await h.approve(await h.create(1))), body = await h.refundBody(r);
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body })).body.code, "ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW");
  delete body.transfer_record;
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/close-without-refund`, { actor: "staff-7", body })).body.code, "ALL_RECEIVED_UNITS_MUST_BE_EXCLUDED");
  assert.equal((await h.detail(r.id)).status, "received"); assert.equal(h.service.domain.returns.get(r.id).attempts.length, 0);
});

test("synthetic COD requires finance reveal and a transfer record; normal projections never disclose IBAN", async t => {
  const order = referenceOrder(); order.method = { kind: "bank_transfer", provider_label: null, masked_destination: null };
  const h = await harness(t, { orders: [order] }); const c = await h.context();
  const lines = [{ order_line_id: 101, quantity: 1, reason_code: "no_longer_needed" }];
  const quote = await h.request("/orders/RF-10517/returns/quote", { body: { expected_order_version: c.order_version, lines } });
  const created = await h.request("/orders/RF-10517/returns", { body: { expected_order_version: c.order_version, quote_token: quote.body.data.quote_token,
    lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })), bank_details: { iban: "SA5300000000000000000000", account_holder: "SYNTHETIC TEST HOLDER" } } });
  assert.equal(created.status, 201);
  const r = await h.receive(await h.approve(await h.detail(created.body.data.return_id)));
  const body = await h.refundBody(r); body.transfer_record = { reference: "SYNTHETIC-TRANSFER-1", transferred_on: new Date().toISOString().slice(0, 10) };
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body })).body.code, "BANK_DETAILS_ACCESS_DENIED");
  const normal = await h.request(`/dashboard/return-requests/${r.id}?contract=partial_returns_v1`, { actor: "staff-7" });
  assert.ok(!JSON.stringify(normal.body).includes("SA5300000000000000000000"));
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-5" })).status, 403);
  const reveal = await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-7" });
  assert.equal(reveal.body.data.iban, "SA5300000000000000000000"); assert.equal(reveal.headers.get("cache-control"), "private, no-store");
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body })).body.data.status, "refunded");
});

test("legacy union, pending decisions and new-command protections", async t => {
  const h = await harness(t);
  const old = await h.request("/dashboard/return-requests/91?contract=partial_returns_v1", { actor: "staff-5" });
  assert.equal(old.body.data.contract_kind, "legacy_return_v0"); assert.equal(old.body.data.lines, undefined);
  assert.equal((await h.request("/dashboard/return-requests/91?contract=partial_returns_v1", { actor: "staff-6" })).status, 403);
  assert.equal((await h.request("/dashboard/return-requests/91/refund", { actor: "staff-7", body: {} })).body.code, "LEGACY_WORKFLOW_UNSUPPORTED");
  const customer = await h.request("/orders/RF-10520/returns/91"); assert.equal(customer.body.data.user, undefined);
  assert.equal((await h.request("/dashboard/return-requests/91/reject", { actor: "staff-5", body: { decision_note: "Synthetic legacy rejection" } })).status, 200);
  assert.equal((await h.request("/dashboard/return-requests/91/approve", { actor: "staff-5", body: { decision_note: null } })).body.code, "INVALID_TRANSITION");
  const r = await h.create();
  assert.equal((await h.request("/orders/RF-10517/return-request", { body: { reason: "changed_mind" } })).body.code, "OPEN_RETURN_EXISTS");
  assert.equal((await h.detail(r.id)).status, "requested");
});

test("HTTP definitive failure requires a fresh explicit attempt; stale quote is distinguished", async t => {
  let outcome = "failed";
  const h = await harness(t, { outcomes: () => outcome }); let r = await h.receive(await h.approve(await h.create()));
  const original = await h.refundBody(r), key = randomUUID();
  const failed = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: original, key });
  assert.equal(failed.status, 502); assert.equal(failed.body.code, "REFUND_FAILED");
  assert.deepEqual((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: original, key })).body, failed.body);
  r = await h.detail(r.id); assert.equal(r.status, "received"); assert.equal(r.refund, null);
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: { ...original, ...h.versions(r) } })).body.code, "STALE_QUOTE");
  outcome = "succeeded";
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: await h.refundBody(r) })).status, 200);
  assert.equal(h.service.domain.returns.get(r.id).attempts.length, 2);
});

test("staged evidence expiry, delete replay and line-addressable unknown-field validation", async t => {
  let clock = Date.now(); const h = await harness(t, { now: () => clock });
  const first = await h.request("/orders/RF-10517/return-evidence", { body: pngForm() });
  const id = first.body.data.id, key = randomUUID();
  const deleted = await h.request(`/orders/RF-10517/return-evidence/${id}`, { method: "DELETE", key });
  assert.deepEqual((await h.request(`/orders/RF-10517/return-evidence/${id}`, { method: "DELETE", key })).body, deleted.body);
  const second = await h.request("/orders/RF-10517/return-evidence", { body: pngForm() });
  clock += 86400000;
  assert.equal((await h.request(`/orders/RF-10517/return-evidence/${second.body.data.id}/content`)).body.code, "EVIDENCE_EXPIRED");
  const c = await h.context();
  const invalid = await h.request("/orders/RF-10517/returns/quote", { body: { expected_order_version: c.order_version, lines: [{ order_line_id: 101, quantity: 1, reason_code: "no_longer_needed", amount: "1.00" }] } });
  assert.equal(invalid.status, 400); assert.equal(invalid.body.field_errors[0].path, "lines.0.amount");
});
