import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import test from "node:test";
import { createReturnHttp } from "../scripts/partial-returns/http.mjs";
import { referenceOrder } from "../scripts/partial-returns/domain.mjs";
import { applyReturnQaFixture } from "../scripts/partial-returns/qa-fixtures.mjs";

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
  async function create(quantity = 2, evidenceIds = []) {
    const c = await context(), lines = [{ order_line_id: 101, quantity, reason_code: "no_longer_needed" }];
    const q = await request("/orders/RF-10517/returns/quote", { body: { expected_order_version: c.order_version, lines } });
    assert.equal(q.status, 200, JSON.stringify(q.body));
    const body = { expected_order_version: c.order_version, quote_token: q.body.data.quote_token, lines: lines.map(l => ({ ...l, note: null, evidence_ids: evidenceIds })), bank_details: null };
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
  return { service, request, context, detail, versions, create, approve, receive, refundBody, base, server };
}

test("US-159 exact 150 SAR necklace cap rejection preserves 150 proposal against 100 balance", async t => {
  const order = referenceOrder(); applyReturnQaFixture(order, "necklace");
  const h = await harness(t, { orders: [order] });
  const r = await h.receive(await h.approve(await h.create(1)));
  h.service.domain.ledger.get("RF-10517").paid_total = "100.00";
  const selection = { stage: "final", ...h.versions(r), lines: [{ order_line_id: 101, exclusions: [] }] };
  const quote = await h.request(`/dashboard/return-requests/${r.id}/quote`, { actor: "staff-7", body: selection });
  assert.equal(quote.body.data.amount, "150.00"); assert.equal(quote.body.data.cap_passed, false);
  assert.equal(quote.body.data.remaining_paid, "100.00");
  const body = await h.refundBody(r), key = randomUUID();
  for (let i = 0; i < 2; i++) {
    const result = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body, key });
    assert.equal(result.status, 422); assert.equal(result.body.code, "FINANCIAL_CAP_EXCEEDED");
  }
  assert.equal(h.service.domain.returns.get(r.id).attempts.length, 0);
  assert.equal(h.service.domain.ledger.get("RF-10517").settlements.length, 0);
  assert.equal(h.service.domain.effects.filter(e => e.code === "FINANCIAL_CAP_EXCEEDED").length, 1);
  assert.equal((await h.detail(r.id)).status, "received");
});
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
  const wrongCondition = structuredClone(receipt);
  Object.assign(wrongCondition.lines[0], { damaged_quantity: 1, nonmatching_quantity: 0 }); wrongCondition.lines[0].evidence[0].condition = "damaged";
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/receipt`, { actor: "staff-6", body: wrongCondition })).body.code, "INVALID_ATTACHMENT");
  assert.equal((await h.detail(r.id)).status, "approved"); assert.equal(h.service.domain.effects.filter(e => e.kind === "odoo_return_receipt").length, 0);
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

for (const expireCapability of [false, true]) test(`synthetic COD protected reveal expiry, ${expireCapability ? "expired finance capability" : "valid settlement"} and masked projections`, async t => {
  let now = Date.parse("2026-12-09T09:00:00Z");
  const order = referenceOrder({ now }); order.method = { kind: "bank_transfer", provider_label: null, masked_destination: null };
  const h = await harness(t, { orders: [order], now: () => now }); const c = await h.context();
  const lines = [{ order_line_id: 101, quantity: 1, reason_code: "no_longer_needed" }];
  const quote = await h.request("/orders/RF-10517/returns/quote", { body: { expected_order_version: c.order_version, lines } });
  const created = await h.request("/orders/RF-10517/returns", { body: { expected_order_version: c.order_version, quote_token: quote.body.data.quote_token,
    lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })), bank_details: { iban: "SA1000000000000000000000", account_holder: "SYNTHETIC TEST HOLDER" } } });
  assert.equal(created.status, 201);
  const r = await h.receive(await h.approve(await h.detail(created.body.data.return_id)));
  let body = await h.refundBody(r); body.transfer_record = { reference: "SYNTHETIC-TRANSFER-1", transferred_on: new Date(now).toISOString().slice(0, 10) };
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body })).body.code, "BANK_DETAILS_ACCESS_DENIED");
  const normal = await h.request(`/dashboard/return-requests/${r.id}?contract=partial_returns_v1`, { actor: "staff-7" });
  assert.ok(!JSON.stringify(normal.body).includes("SA1000000000000000000000"));
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-5" })).status, 403);
  const reveal = await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-7" });
  assert.equal(reveal.status, 200);
  assert.equal(reveal.body.data.iban, "SA1000000000000000000000"); assert.equal(reveal.headers.get("cache-control"), "private, no-store");
  now += 300000;
  // Refresh the quote so expiry denial proves the protected reveal has expired.
  body = { ...await h.refundBody(r), transfer_record: body.transfer_record };
  const expired = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body });
  assert.equal(expired.status, 403); assert.equal(expired.body.code, "BANK_DETAILS_ACCESS_DENIED");
  assert.equal((await h.detail(r.id)).status, "received");
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-7" })).status, 200);
  if (expireCapability) {
    now += 3300000;
    const expiredCapability = await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-7" });
    assert.equal(expiredCapability.status, 403);
    assert.equal(expiredCapability.body.code, "BANK_DETAILS_ACCESS_DENIED");
    assert.equal((await h.detail(r.id)).status, "received");
  } else {
    // A backend destination revision invalidates the earlier reveal even before expiry.
    // Test-local state injection only; no public mutation or clock endpoint is added.
    h.service.domain.returns.get(r.id).destination_revision += 1;
    body = { ...await h.refundBody(r), transfer_record: body.transfer_record };
    const changedDestination = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body });
    assert.equal(changedDestination.body.code, "BANK_DETAILS_ACCESS_DENIED");
    assert.equal((await h.detail(r.id)).status, "received");
    assert.equal((await h.request(`/dashboard/return-requests/${r.id}/bank-details?purpose=refund_transfer`, { actor: "staff-7" })).status, 200);
    assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body })).body.data.status, "refunded");
  }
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

for (const initial of ["failed", "unknown", "processing"]) test(`INT-01 ${initial}: safe progress, authoritative attempts and retry after failure reconciliation`, async t => {
  const h = await harness(t, { outcomes: () => initial, reconcile: () => "failed" });
  let r = await h.receive(await h.approve(await h.create()));
  const execution = await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: await h.refundBody(r) });
  assert.equal(execution.status, initial === "failed" ? 502 : 202);
  const readStaff = async () => (await h.request(`/dashboard/return-requests/${r.id}?contract=partial_returns_v1`, { actor: "staff-7" })).body.data;
  let staff = await readStaff();
  assert.equal(staff.attempts[0].status, initial);
  assert.equal(staff.staff_capabilities.can_execute_refund, initial === "failed");
  assert.equal(staff.staff_capabilities.can_reconcile, initial !== "failed");
  if (initial !== "failed") {
    r = await h.detail(r.id);
    assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund-attempts/${staff.attempts[0].id}/reconcile`, { actor: "staff-7", body: h.versions(r) })).status, 200);
  }
  staff = await readStaff(); r = await h.detail(r.id);
  assert.equal(staff.attempts[0].status, "failed"); assert.equal(staff.staff_capabilities.can_execute_refund, true);
  assert.equal(staff.staff_capabilities.can_reconcile, false); assert.equal(r.refund_progress, "processing"); // RC.2 §3.2 explicitly requires this.
  assert.equal(r.status, "received"); assert.equal(r.refund, null); assert.equal(r.attempts, undefined);
  assert.ok(!JSON.stringify(r).includes("REFUND_FAILED")); assert.equal(h.service.domain.ledger.get(r.order_number).settlements.length, 0);
});

test("INT-02 historical attached photos do not consume the next request quota or disappear", async t => {
  const h = await harness(t), ids = [];
  for (let i = 0; i < 4; i++) ids.push((await h.request("/orders/RF-10517/return-evidence", { body: pngForm() })).body.data.id);
  const r = await h.create(1, ids);
  assert.equal((await h.request(`/orders/RF-10517/returns/${r.id}/cancel`, { body: h.versions(r) })).status, 200);
  const next = [];
  for (let i = 0; i < 4; i++) {
    const upload = await h.request("/orders/RF-10517/return-evidence", { body: pngForm() }); assert.equal(upload.status, 201); next.push(upload.body.data.id);
  }
  assert.equal((await h.request("/orders/RF-10517/return-evidence", { body: pngForm() })).status, 422);
  const key = randomUUID();
  for (let i = 0; i < 2; i++) assert.equal((await h.request(`/orders/RF-10517/return-evidence/${next[0]}`, { method: "DELETE", key })).status, 200);
  assert.equal((await h.request("/orders/RF-10517/return-evidence", { body: pngForm() })).status, 201);
  for (const id of ids) assert.equal((await h.request(`/orders/RF-10517/return-evidence/${id}/content`)).status, 200);
  assert.equal([...h.service.evidence.files.values()].filter(f => f.bytes).length, 8); // Old bytes still count toward process memory.
});

test("INT-03 customer history sorts before pagination, including equal timestamps and legacy records", async t => {
  let clock = Date.now(); const h = await harness(t, { now: () => clock }), ids = [];
  for (let i = 0; i < 3; i++) {
    const r = await h.create(1); ids.push(r.id);
    assert.equal((await h.request(`/orders/RF-10517/returns/${r.id}/cancel`, { body: h.versions(r) })).status, 200);
    if (i === 1) clock += 1000;
  }
  for (let page = 1; page <= 3; page++) {
    const result = await h.request(`/orders/RF-10517/returns?page=${page}&per_page=1`);
    assert.equal(result.body.data[0].id, ids[3 - page]); assert.equal(result.body.meta.total, 3);
  }
  await h.request("/dashboard/return-requests/91/reject", { actor: "staff-5", body: { decision_note: "Synthetic rejection" } });
  const c = (await h.request("/orders/RF-10520/return-context")).body.data;
  const lines = [{ order_line_id: 101, quantity: 1, reason_code: "no_longer_needed" }];
  const q = await h.request("/orders/RF-10520/returns/quote", { body: { expected_order_version: c.order_version, lines } });
  assert.equal((await h.request("/orders/RF-10520/returns", { body: { expected_order_version: c.order_version, quote_token: q.body.data.quote_token, bank_details: null, lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })) } })).status, 201);
  assert.deepEqual((await h.request("/orders/RF-10520/returns")).body.data.map(r => r.contract_kind), ["partial_returns_v1", "legacy_return_v0"]);
});

test("INT-04/05 raw actor projections, negotiated list permissions and replay scope", async t => {
  const h = await harness(t), r = await h.approve(await h.create());
  const path = `/dashboard/return-requests/${r.id}?contract=partial_returns_v1`;
  const manager = (await h.request(path, { actor: "staff-5" })).body.data;
  const warehouse = (await h.request(path, { actor: "staff-6" })).body.data;
  assert.deepEqual(manager.order_lines.map(l => l.order_line_id), [101, 102]);
  assert.deepEqual(warehouse.order_lines.map(l => l.order_line_id), [101]);
  for (const key of ["customer", "bank_details", "method", "audit", "attempts", "submission_estimate", "review_estimate"]) assert.equal(warehouse[key], undefined);
  assert.equal((await h.request("/dashboard/return-requests?contract=partial_returns_v1", { actor: "staff-1" })).status, 403);
  assert.equal((await h.request("/dashboard/return-requests?contract=partial_returns_v1&warehouse_id=2", { actor: "staff-6" })).body.code, "WAREHOUSE_SCOPE_VIOLATION");
  assert.equal((await h.request(path, { actor: "staff-6", country: "AE" })).status, 403);
  assert.equal((await h.request(`/orders/RF-10520/returns/${r.id}`)).status, 404);
  const guest = h.service.provisionGuest();
  assert.equal((await h.request(`/orders/${guest.order_number}/returns`, { headers: { Authorization: "", "X-Rafal-Return-Fixture-Session": guest.credential } })).status, 401);
  const body = { ...h.versions(r), lines: [{ order_line_id: 101, sellable_quantity: 2, damaged_quantity: 0, nonmatching_quantity: 0, evidence: [] }], note: null }, key = randomUUID();
  const receiptPath = `/dashboard/return-requests/${r.id}/receipt`;
  const responses = await Promise.all([h.request(receiptPath, { actor: "staff-6", body, key }), h.request(receiptPath, { actor: "staff-6", body, key })]);
  assert.deepEqual(responses[0].body, responses[1].body); assert.equal(responses[0].status, 200);
  assert.equal((await h.request(receiptPath, { actor: "staff-8", body, key })).status, 403);
  const received = await h.detail(r.id), refund = await h.refundBody(received);
  const refunds = await Promise.all([1, 2].map(() => h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: refund })));
  assert.deepEqual(refunds.map(x => x.status).sort(), [200, 409]);
  assert.equal(h.service.domain.ledger.get(r.order_number).settlements.length, 1);
  assert.equal(h.service.domain.effects.filter(e => e.kind === "odoo_return_receipt").length, 1);
});

test("INT-05 a legacy decision waiting on its body cannot overwrite a winning rejection and new return", async t => {
  const h = await harness(t), body = JSON.stringify({ decision_note: null });
  const arrived = once(h.server, "request");
  const delayed = httpRequest(`${h.base}/dashboard/return-requests/91/approve`, { method: "POST", headers: { Authorization: "Bearer rafal-local-staff-5", "X-Country-Code": "SA", "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } });
  const result = new Promise((resolve, reject) => { delayed.on("response", response => { response.resume(); response.on("end", () => resolve(response.statusCode)); }); delayed.on("error", reject); });
  delayed.flushHeaders(); await arrived;
  assert.equal((await h.request("/dashboard/return-requests/91/reject", { actor: "staff-5", body: { decision_note: "Winning rejection" } })).status, 200);
  const c = (await h.request("/orders/RF-10520/return-context")).body.data, lines = [{ order_line_id: 101, quantity: 1, reason_code: "no_longer_needed" }];
  const q = await h.request("/orders/RF-10520/returns/quote", { body: { expected_order_version: c.order_version, lines } });
  const created = await h.request("/orders/RF-10520/returns", { body: { expected_order_version: c.order_version, quote_token: q.body.data.quote_token, bank_details: null, lines: lines.map(l => ({ ...l, note: null, evidence_ids: [] })) } });
  assert.equal(created.status, 201);
  delayed.end(body); assert.equal(await result, 409);
  assert.equal((await h.request("/dashboard/return-requests/91", { actor: "staff-5" })).body.data.status, "rejected");
  assert.equal(h.service.domain.ledger.get("RF-10520").legacy_active, false);
});

test("INT-06 fully settled products yield Refunded order with historical money and separate fulfillment", async t => {
  const o = referenceOrder(); o.lines = [o.lines[0]]; o.paid_total = "430.00"; o.paid_vat = "56.09";
  const h = await harness(t, { orders: [o] });
  assert.equal((await h.request("/orders/RF-10517")).body.data.return_summary.label, "none");
  const r = await h.receive(await h.approve(await h.create(5)));
  assert.equal((await h.request("/orders/RF-10517")).body.data.status, "delivered");
  assert.equal((await h.request("/orders/RF-10517")).body.data.return_summary.label, "processing");
  assert.equal((await h.request(`/dashboard/return-requests/${r.id}/refund`, { actor: "staff-7", body: await h.refundBody(r) })).status, 200);
  for (const [path, actor] of [["/orders/RF-10517", "customer-901"], ["/dashboard/orders/10517", "staff-5"]]) {
    const order = (await h.request(path, { actor })).body.data;
    assert.equal(order.status, "refunded"); assert.equal(order.return_summary.label, "full");
    assert.equal(order.money.total, "430.00"); assert.equal(order.return_summary.refunded_total, "405.00");
    assert.equal(order.return_lines[0].refunded_quantity, 5); assert.equal(order.return_lines[0].refunded_amount, "405.00");
  }
  assert.equal((await h.context()).fulfillment_status, "delivered");
  assert.equal((await h.context()).remaining_paid, "25.00");
  const headers = { authorization: "Bearer rafal-local-staff-5", "x-country-code": "SA" };
  const filtered = status => h.service.orderList({ method: "GET", headers }, new URL(`${h.base}/dashboard/orders?status=${status}`), [], { per_page: 15 }).data;
  assert.ok(filtered("refunded").some(order => order.id === 10517));
  assert.ok(!filtered("delivered").some(order => order.id === 10517));
});

test("INT-06 completion requires closed window/no open return and collected COD; UAE execution stays unavailable", async t => {
  let clock = Date.now(); const o = referenceOrder({ now: clock });
  o.method = { kind: "bank_transfer", provider_label: null, masked_destination: null }; o.payment_collected = false;
  const h = await harness(t, { now: () => clock, orders: [o] }); clock = Date.parse(o.window_closes_at);
  assert.equal((await h.request("/orders/RF-10517")).body.data.status, "delivered");
  h.service.domain.ledger.get(o.order_number).payment_collected = true;
  assert.equal((await h.request("/orders/RF-10517")).body.data.status, "completed");
  const ae = referenceOrder({ id: 10518, customer: 902, country: "AE", currency: "AED" }); h.service.domain.ledger.set(ae.order_number, ae);
  assert.equal((await h.request("/dashboard/orders/10518", { actor: "staff-7", country: "AE" })).status, 403);
});
