import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { calculateRefund, CalculationError } from "./calculator.mjs";

export const OPEN = new Set(["requested", "approved", "partially_approved", "received"]);
export const REASONS = ["damaged", "not_as_described", "engraving_error", "no_longer_needed", "other"];
export const CONDITIONS = ["sellable", "damaged", "nonmatching"];
export const canonical = value => JSON.stringify(sort(value));
function sort(value) { return Array.isArray(value) ? value.map(sort) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(k => [k, sort(value[k])])) : value; }
export class DomainError extends Error {
  constructor(status, code, path = "$", line = null) { super(code); Object.assign(this, { status, code, path, line }); }
}
export function demand(condition, status, code, path = "$", line = null) { if (!condition) throw new DomainError(status, code, path, line); }
export function fields(value, keys, path = "$") {
  demand(value && typeof value === "object" && !Array.isArray(value), 400, "INVALID_REQUEST", path);
  for (const key of Object.keys(value)) demand(keys.includes(key), 400, "INVALID_REQUEST", path === "$" ? key : `${path}.${key}`);
  for (const key of keys) demand(Object.hasOwn(value, key), 400, "INVALID_REQUEST", path === "$" ? key : `${path}.${key}`);
}
export const count = value => Number.isSafeInteger(value) && value >= 0;
export const textValid = (value, limit, required = false) => value === null ? !required : typeof value === "string" && value.length <= limit && (!required || !!value.trim());
const total = values => values.reduce((a, b) => a + b, 0);
const received = line => line.receipt ? total(CONDITIONS.map(c => line.receipt[`${c}_quantity`])) : 0;

export function createReturnDomain({ orders = [], now = () => Date.now(), outcomes = () => "succeeded", reconcile = () => "succeeded" } = {}) {
  const ledger = new Map(orders.map(o => [o.order_number, structuredClone(o)]));
  const returns = new Map(), commands = new Map(), effects = [], key = randomBytes(32);
  let nextReturn = 201, nextLine = 501, nextAttempt = 901;
  const stamp = () => new Date(now()).toISOString();
  const records = order => [...returns.values()].filter(r => r.order_id === order.order_id);
  const current = (o, r) => ({ order_version: o.order_version, return_version: r?.version ?? null, return_id: r?.id ?? null, status: r?.status ?? null });
  function bump(o, r) { o.order_version++; r.version++; r.order_version = o.order_version; r.updated_at = stamp(); }
  function transition(o, r, status, actor, action = status) {
    r.status = status; bump(o, r); r.history.push({ status, occurred_at: stamp() });
    r.audit.push({ action, actor_id: actor?.id ?? null, occurred_at: stamp() });
    effects.push({ kind: "lifecycle_notification", return_id: r.id, status, occurred_at: stamp() });
  }
  function expire(o) {
    for (const r of records(o)) if (["approved", "partially_approved"].includes(r.status) && now() >= Date.parse(r.approved_at) + 14 * 86400000) {
      r.cancellation_reason = "receipt_timeout"; transition(o, r, "cancelled", null);
    }
  }
  function quantities(o, id) {
    let open = 0, retained = 0, physical = 0, refunded = 0;
    for (const r of records(o)) {
      const l = r.lines.find(l => l.order_line_id === id); if (!l) continue;
      if (OPEN.has(r.status)) open += r.status === "requested" ? l.requested_quantity : l.approved_quantity;
      // Accepted local shortage policy: retain the approved allocation at receipt closure.
      else if (r.receipt_confirmed_at) retained += l.approved_quantity;
      physical += received(l) - l.refunded_quantity; refunded += l.refunded_quantity;
    }
    const available = o.lines.find(l => l.order_line_id === id).delivered_quantity - open - retained;
    demand(available >= 0, 422, "INVALID_QUANTITY");
    return { available_quantity: available, open_reserved_quantity: open, closed_retained_quantity: retained, received_unrefunded_quantity: physical, refunded_quantity: refunded };
  }
  function authorize(o, actor, permission = "read") {
    demand(actor, 401, "UNAUTHENTICATED");
    demand(o, 404, "ORDER_NOT_FOUND");
    if (actor.kind === "customer" || actor.kind === "guest") {
      demand(actor.country === o.country_code && actor.id === o.customer_id && (actor.kind !== "guest" || actor.order === o.order_number), 404, "ORDER_NOT_FOUND");
      demand(["read", "customer"].includes(permission), 403, "FORBIDDEN");
    } else {
      demand(actor.country === o.country_code && actor.countries.includes(o.country_code), 403, "FORBIDDEN");
      const has = p => actor.permissions.includes(p);
      demand(permission === "read" ? has("returns.manage") || has("orders.refund") || has("returns.receive") : has(permission), 403, "FORBIDDEN");
      if (permission === "returns.receive" || permission === "read" && !has("returns.manage") && !has("orders.refund"))
        demand(actor.warehouses.includes(o.original_warehouse_id), 403, "WAREHOUSE_SCOPE_VIOLATION");
    }
  }
  function versions(o, r, body) {
    demand(Number.isSafeInteger(body.expected_order_version) && (!r || Number.isSafeInteger(body.expected_return_version)), 428, "PRECONDITION_REQUIRED");
    demand(body.expected_order_version === o.order_version && (!r || body.expected_return_version === r.version), 409, "STALE_RESOURCE_VERSION");
  }
  function eligible(o) {
    demand(o.financial_data_status === "available", 422, "HISTORICAL_FINANCIAL_DATA_UNAVAILABLE");
    demand(o.delivered_at && o.window_closes_at && now() < Date.parse(o.window_closes_at), 422, "RETURN_WINDOW_EXPIRED");
    demand(o.lines.every(l => l.delivered_quantity === l.purchased_quantity), 409, "INVALID_TRANSITION");
    demand(!o.legacy_active, 409, "LEGACY_WORKFLOW_UNSUPPORTED");
    demand(!records(o).some(r => OPEN.has(r.status)), 409, "OPEN_RETURN_EXISTS");
  }
  function uniqueLines(lines, expected, keys) {
    demand(Array.isArray(lines) && lines.length > 0 && lines.length <= 100, 400, "INVALID_REQUEST", "lines");
    const ids = new Set();
    lines.forEach((l, i) => {
      fields(l, keys, `lines.${i}`);
      demand(Number.isSafeInteger(l.order_line_id) && !ids.has(l.order_line_id) && expected.includes(l.order_line_id), 400, "INVALID_REQUEST", `lines.${i}.order_line_id`, l.order_line_id);
      ids.add(l.order_line_id);
    });
    return structuredClone(lines);
  }
  function selection(o, r, body, stage) {
    const expected = stage === "customer" ? o.lines : r.lines.filter(l => stage === "review" || l.receipt);
    const keys = stage === "customer" ? ["order_line_id", "quantity", "reason_code"] : stage === "review" ? ["order_line_id", "approved_quantity", "rejection_reason", "rafal_fault"] : ["order_line_id", "exclusions"];
    const lines = uniqueLines(body.lines, expected.map(l => l.order_line_id), keys);
    if (stage !== "customer") demand(lines.length === expected.length, 400, "INVALID_REQUEST", "lines");
    const calculation = lines.map((line, i) => {
      const p = `lines.${i}`, id = line.order_line_id;
      if (stage === "customer") {
        const historical = o.lines.find(l => l.order_line_id === id);
        demand(count(line.quantity) && line.quantity > 0 && line.quantity <= quantities(o, id).available_quantity, 422, "INVALID_QUANTITY", `${p}.quantity`, id);
        demand(REASONS.includes(line.reason_code) && (!historical.is_personalized || REASONS.slice(0, 3).includes(line.reason_code)), 422, "INVALID_RETURN_REASON", `${p}.reason_code`, id);
        return { order_line_id: id, quantity: line.quantity, rafal_fault: null };
      }
      const stored = r.lines.find(l => l.order_line_id === id);
      if (stage === "review") {
        demand(count(line.approved_quantity) && line.approved_quantity <= stored.requested_quantity, 422, "INVALID_QUANTITY", `${p}.approved_quantity`, id);
        demand(textValid(line.rejection_reason, 250, line.approved_quantity < stored.requested_quantity), 422, "REJECTION_REASON_REQUIRED", `${p}.rejection_reason`, id);
        demand(line.approved_quantity ? typeof line.rafal_fault === "boolean" : line.rafal_fault === null, 400, "INVALID_REQUEST", `${p}.rafal_fault`, id);
        return { order_line_id: id, quantity: line.approved_quantity, rafal_fault: line.rafal_fault };
      }
      demand(Array.isArray(line.exclusions) && line.exclusions.length <= 20, 400, "INVALID_REQUEST", `${p}.exclusions`, id);
      const counts = Object.fromEntries(CONDITIONS.map(c => [c, 0])), buckets = new Set();
      for (const [j, e] of line.exclusions.entries()) {
        fields(e, ["receipt_condition", "quantity", "reason_code", "reason_text"], `${p}.exclusions.${j}`);
        demand(CONDITIONS.includes(e.receipt_condition) && ["used", "customer_damage", "nonmatching", "other"].includes(e.reason_code), 400, "INVALID_REQUEST", `${p}.exclusions.${j}`, id);
        demand(count(e.quantity) && e.quantity > 0, 422, "INVALID_QUANTITY", `${p}.exclusions.${j}.quantity`, id);
        demand(textValid(e.reason_text, 250, e.reason_code === "other"), 422, "EXCLUSION_REASON_REQUIRED", `${p}.exclusions.${j}.reason_text`, id);
        const bucket = `${e.receipt_condition}:${e.reason_code}:${e.reason_text?.trim() ?? ""}`;
        demand(!buckets.has(bucket), 400, "INVALID_REQUEST", `${p}.exclusions.${j}`, id); buckets.add(bucket);
        counts[e.receipt_condition] += e.quantity;
        demand(counts[e.receipt_condition] <= stored.receipt[`${e.receipt_condition}_quantity`], 422, "INVALID_QUANTITY", `${p}.exclusions.${j}.quantity`, id);
      }
      demand(counts.nonmatching === stored.receipt.nonmatching_quantity && line.exclusions.filter(e => e.receipt_condition === "nonmatching").every(e => e.reason_code === "nonmatching"), 422, "EXCLUSION_REASON_REQUIRED", `${p}.exclusions`, id);
      line.exclusions = line.exclusions.map(e => ({ ...e, reason_text: e.reason_text?.trim() || null })).sort((a, b) => canonical(a).localeCompare(canonical(b)));
      return { order_line_id: id, quantity: received(stored) - total(Object.values(counts)), rafal_fault: stored.rafal_fault };
    });
    return { lines: lines.sort((a, b) => a.order_line_id - b.order_line_id), calculation: calculation.sort((a, b) => a.order_line_id - b.order_line_id) };
  }
  function quote(o, r, actor, body, stage, issued = stamp()) {
    if (stage === "customer") eligible(o);
    else demand(r.status === (stage === "review" ? "requested" : "received"), 409, "INVALID_TRANSITION");
    const normalized = selection(o, r, body, stage);
    const value = calculateRefund(o, normalized.calculation, stage);
    demand(stage === "final" || value.cap_passed, 422, "FINANCIAL_CAP_EXCEEDED");
    const result = { stage, order_version: o.order_version, return_version: r?.version ?? null, quoted_at: issued,
      quote_token: null, selection: { lines: normalized.lines }, ...value, method: { ...o.method } };
    if (stage !== "review") result.quote_token = `${Buffer.from(JSON.stringify({ time: issued, order: o.order_version, return: r?.version ?? null, policy: 1 })).toString("base64url")}.${mac(o, r, actor, result)}`;
    return result;
  }
  function mac(o, r, actor, q) {
    return createHmac("sha256", key).update(canonical({ quote: { ...q, quote_token: null }, actor: actor.session,
      country: o.country_code, order: o.order_id, return: r?.id ?? null, policy: 1, tender: o.tender_reference, destination: r?.destination_revision ?? null })).digest("base64url");
  }
  function verifyQuote(o, r, actor, body, stage) {
    demand(typeof body.quote_token === "string", 428, "PRECONDITION_REQUIRED", "quote_token");
    const [time, signature, extra] = body.quote_token.split(".");
    demand(!extra && typeof signature === "string" && /^[A-Za-z0-9_-]{43}$/.test(signature), 409, "INVALID_QUOTE");
    let metadata;
    try { metadata = JSON.parse(Buffer.from(time, "base64url").toString()); } catch { throw new DomainError(409, "INVALID_QUOTE"); }
    demand(metadata && typeof metadata === "object" && typeof metadata.time === "string", 409, "INVALID_QUOTE");
    const issued = metadata.time;
    demand(Number.isFinite(Date.parse(issued)) && Date.parse(issued) <= now(), 409, "INVALID_QUOTE");
    demand(metadata.order === o.order_version && metadata.return === (r?.version ?? null) && metadata.policy === 1, 409, "STALE_QUOTE");
    const q = quote(o, r, actor, body, stage, issued), expected = q.quote_token.split(".")[1];
    demand(timingSafeEqual(Buffer.from(signature), Buffer.from(expected)), 409, "INVALID_QUOTE");
    return q;
  }
  function acknowledgement(o, r, operation, attempt = null) { return { operation_id: operation, return_id: r.id, reference: r.reference, status: r.status, version: r.version, order_id: o.order_id, order_version: o.order_version, attempt_id: attempt }; }
  function errorResult(error, o, r) {
    const e = error instanceof CalculationError ? new DomainError(422, error.code) : error;
    if (!(e instanceof DomainError)) throw error;
    return { status: e.status, body: { success: false, message: "The return operation could not be completed.", data: null, code: e.code,
      errors: { [e.path]: ["Review this value."] }, field_errors: [{ path: e.path, code: e.code, order_line_id: e.line }], current: o ? current(o, r) : null, attempt_id: e.attempt ?? null } };
  }
  const success = (data, status = 200) => ({ status, body: { success: true, message: "OK", data } });
  function command(o, r, actor, name, uuid, body, permission, run) {
    authorize(o, actor, permission); expire(o);
    demand(typeof uuid === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid), 428, "PRECONDITION_REQUIRED", "Idempotency-Key");
    const scope = canonical([actor.session, actor.country, o.order_id, name, r?.id, uuid]), fingerprint = canonical(body);
    const previous = commands.get(scope);
    if (previous) { demand(previous.fingerprint === fingerprint, 409, "IDEMPOTENCY_CONFLICT"); return structuredClone(previous.result); }
    let result;
    try { result = run(randomUUID()); } catch (error) { result = errorResult(error, o, r); }
    commands.set(scope, { fingerprint, result: structuredClone(result) });
    return result;
  }
  function create(o, actor, body, uuid, validateAttachments = () => {}, attach = () => {}) {
    return command(o, null, actor, "create", uuid, body, "customer", operation => {
      fields(body, ["expected_order_version", "quote_token", "lines", "bank_details"]); versions(o, null, body); eligible(o);
      demand(Array.isArray(body.lines), 400, "INVALID_REQUEST", "lines");
      const selected = body.lines.map((l, i) => {
        fields(l, ["order_line_id", "quantity", "reason_code", "note", "evidence_ids"], `lines.${i}`);
        demand(textValid(l.note, 500, l.reason_code === "other"), 400, "INVALID_REQUEST", `lines.${i}.note`, l.order_line_id);
        validateAttachments(l, i, "customer_request");
        return { order_line_id: l.order_line_id, quantity: l.quantity, reason_code: l.reason_code };
      });
      const q = verifyQuote(o, null, actor, { ...body, lines: selected }, "customer");
      if (o.method.kind === "original_payment") demand(body.bank_details === null, 400, "INVALID_REQUEST", "bank_details");
      else {
        fields(body.bank_details, ["iban", "account_holder"], "bank_details");
        // Simulation never accepts arbitrary banking data.
        demand(body.bank_details.iban === "SA5300000000000000000000" && body.bank_details.account_holder === "SYNTHETIC TEST HOLDER", 422, "INVALID_IBAN", "bank_details.iban");
      }
      const id = nextReturn++, time = stamp();
      const r = { contract_kind: "partial_returns_v1", id, reference: `${o.order_number}-R${records(o).length + 1}`, order_id: o.order_id,
        order_number: o.order_number, country_code: o.country_code, currency: o.currency, version: 1, order_version: ++o.order_version,
        status: "requested", created_at: time, updated_at: time, lines: body.lines.map(l => ({ id: nextLine++, order_line_id: l.order_line_id,
          requested_quantity: l.quantity, reason_code: l.reason_code, note: l.note, evidence_ids: [...l.evidence_ids], approved_quantity: null,
          rejected_quantity: null, rejection_reason: null, rafal_fault: null, receipt: null, exclusions: null, refunded_quantity: 0, refunded_amount: "0.00", refunded_vat: "0.00" })),
        instructions: null, cancellation_reason: null, closure_reason: null, receipt_confirmed_at: null, refund: null, refund_progress: "not_started",
        method: { ...o.method }, history: [{ status: "requested", occurred_at: time }], submission_estimate: snapshot(q), review_estimate: null,
        receipt_evidence: null, receipt_note: null, attempts: [], audit: [{ action: "requested", actor_id: actor.id, occurred_at: time }],
        bank_details: body.bank_details ? { ...body.bank_details } : null, destination_revision: body.bank_details ? 1 : null, approved_at: null };
      returns.set(id, r); attach(r); effects.push({ kind: "lifecycle_notification", return_id: id, status: "requested", occurred_at: time });
      return success(acknowledgement(o, r, operation), 201);
    });
  }
  function review(o, r, actor, body, uuid) {
    return command(o, r, actor, "review", uuid, body, "returns.manage", operation => {
      fields(body, ["expected_order_version", "expected_return_version", "lines", "instructions"]); versions(o, r, body);
      const q = quote(o, r, actor, body, "review"), approved = total(q.lines.map(l => l.quantity));
      demand(approved ? textValid(body.instructions, 500, true) : body.instructions === null, 422, "RETURN_INSTRUCTIONS_REQUIRED", "instructions");
      for (const decision of q.selection.lines) { const l = r.lines.find(l => l.order_line_id === decision.order_line_id); Object.assign(l, decision, { rejected_quantity: l.requested_quantity - decision.approved_quantity }); }
      r.instructions = body.instructions; r.review_estimate = snapshot(q); r.approved_at = approved ? stamp() : null;
      if (!approved) r.closure_reason = "review_rejected";
      transition(o, r, !approved ? "rejected" : approved === total(r.lines.map(l => l.requested_quantity)) ? "approved" : "partially_approved", actor);
      return success(acknowledgement(o, r, operation));
    });
  }
  function cancel(o, r, actor, body, uuid) {
    return command(o, r, actor, "cancel", uuid, body, "customer", operation => {
      fields(body, ["expected_order_version", "expected_return_version"]);
      demand(r.status === "requested", 409, "INVALID_TRANSITION"); versions(o, r, body);
      r.cancellation_reason = "customer_cancelled"; transition(o, r, "cancelled", actor);
      return success(acknowledgement(o, r, operation));
    });
  }
  function receipt(o, r, actor, body, uuid, validateAttachments = () => {}, attach = () => {}) {
    return command(o, r, actor, "receipt", uuid, body, "returns.receive", operation => {
      fields(body, ["expected_order_version", "expected_return_version", "lines", "note"]); versions(o, r, body);
      demand(["approved", "partially_approved"].includes(r.status) && !r.receipt_confirmed_at, 409, "INVALID_TRANSITION");
      demand(textValid(body.note, 500), 400, "INVALID_REQUEST", "note");
      const expected = r.lines.filter(l => l.approved_quantity > 0), lines = uniqueLines(body.lines, expected.map(l => l.order_line_id), ["order_line_id", "sellable_quantity", "damaged_quantity", "nonmatching_quantity", "evidence"]);
      demand(lines.length === expected.length, 400, "INVALID_REQUEST", "lines");
      for (const [i, l] of lines.entries()) {
        const approved = expected.find(e => e.order_line_id === l.order_line_id).approved_quantity;
        demand(CONDITIONS.every(c => count(l[`${c}_quantity`])) && total(CONDITIONS.map(c => l[`${c}_quantity`])) <= approved, 422, "INVALID_QUANTITY", `lines.${i}`, l.order_line_id);
        validateAttachments(l, i, "warehouse_receipt");
      }
      demand(total(lines.flatMap(l => CONDITIONS.map(c => l[`${c}_quantity`]))) > 0, 422, "INVALID_QUANTITY", "lines");
      r.receipt_evidence = [];
      for (const l of lines) {
        const stored = r.lines.find(s => s.order_line_id === l.order_line_id);
        stored.receipt = Object.fromEntries(CONDITIONS.map(c => [`${c}_quantity`, l[`${c}_quantity`]]));
        stored.receipt.missing_quantity = stored.approved_quantity - received(stored);
        r.receipt_evidence.push(...l.evidence.map(e => ({ ...e, order_line_id: l.order_line_id })));
      }
      r.receipt_note = body.note; r.receipt_confirmed_at = stamp(); attach(r);
      transition(o, r, "received", actor);
      effects.push({ kind: "odoo_return_receipt", return_id: r.id, lines: lines.map(l => ({ order_line_id: l.order_line_id, sellable_quantity: l.sellable_quantity, damaged_quantity: l.damaged_quantity })), occurred_at: stamp() });
      return success(acknowledgement(o, r, operation));
    });
  }
  function settle(o, r, attempt, actor) {
    demand(!r.refund, 409, "INVALID_TRANSITION");
    const q = attempt.frozen;
    r.refund = { amount: q.amount, vat: q.vat, refunded_at: stamp(), method: q.method, lines: q.lines, fees: q.fees };
    for (const l of r.lines) {
      const refund = q.lines.find(x => x.order_line_id === l.order_line_id);
      if (refund) Object.assign(l, { refunded_quantity: refund.quantity, refunded_amount: refund.amount, refunded_vat: refund.vat, exclusions: q.selection.lines.find(x => x.order_line_id === l.order_line_id).exclusions });
    }
    o.settlements.push({ lines: q.lines.filter(l => l.quantity > 0).map(l => ({ ...l, rafal_fault: r.lines.find(x => x.order_line_id === l.order_line_id).rafal_fault })), fees: q.fees });
    r.refund_progress = "complete"; transition(o, r, "refunded", actor);
  }
  function resolve(o, r, attempt, actor, outcome) {
    demand(["succeeded", "failed", "unknown", "processing"].includes(outcome), 503, "SERVICE_UNAVAILABLE");
    attempt.status = outcome; attempt.reconciliation_required = ["unknown", "processing"].includes(outcome);
    attempt.safe_code = outcome === "failed" ? "REFUND_FAILED" : attempt.reconciliation_required ? "REFUND_OUTCOME_UNKNOWN" : null;
    if (!attempt.reconciliation_required) {
      r.audit.push({ action: `refund_${outcome}`, actor_id: actor.id, occurred_at: stamp() });
      attempt.completed_at = stamp();
      if (outcome === "succeeded") settle(o, r, attempt, actor);
      else { bump(o, r); effects.push({ kind: "manager_alert", return_id: r.id, code: "REFUND_FAILED", attempt_id: attempt.id }); }
    }
  }
  function refund(o, r, actor, body, uuid, close = false, validateBank = () => {}) {
    return command(o, r, actor, close ? "close" : "refund", uuid, body, "orders.refund", operation => {
      fields(body, ["expected_order_version", "expected_return_version", "quote_token", "lines", ...(!close ? ["transfer_record"] : [])]); versions(o, r, body);
      demand(!r.attempts.some(a => a.status !== "failed"), 409, "REFUND_RECONCILIATION_REQUIRED");
      const q = verifyQuote(o, r, actor, body, "final");
      if (close) {
        demand(q.lines.every(l => l.quantity === 0), 422, "ALL_RECEIVED_UNITS_MUST_BE_EXCLUDED");
        for (const l of q.selection.lines) r.lines.find(x => x.order_line_id === l.order_line_id).exclusions = l.exclusions;
        r.closure_reason = "all_received_excluded"; transition(o, r, "rejected", actor);
        return success(acknowledgement(o, r, operation));
      }
      if (!q.cap_passed) { effects.push({ kind: "manager_alert", return_id: r.id, code: "FINANCIAL_CAP_EXCEEDED", operation_id: operation }); throw new DomainError(422, "FINANCIAL_CAP_EXCEEDED"); }
      demand(q.amount !== "0.00", 409, "ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW");
      if (o.method.kind === "bank_transfer") validateBank();
      else demand(body.transfer_record === null, 422, "INVALID_TRANSFER_RECORD", "transfer_record");
      const outcome = outcomes(o, r); // Trusted local fixture, never supplied by HTTP command.
      demand(["succeeded", "failed", "unknown", "processing"].includes(outcome), 503, "SERVICE_UNAVAILABLE");
      const attempt = { id: nextAttempt++, status: "processing", created_at: stamp(), completed_at: null, amount: q.amount, vat: q.vat,
        safe_code: null, reconciliation_required: true, transfer_record: body.transfer_record, frozen: snapshot(q) };
      r.attempts.push(attempt); r.refund_progress = "processing"; bump(o, r);
      r.audit.push({ action: "refund_attempt_created", actor_id: actor.id, occurred_at: stamp() });
      resolve(o, r, attempt, actor, outcome);
      if (outcome === "failed") { const error = new DomainError(502, "REFUND_FAILED"); error.attempt = attempt.id; throw error; }
      return success(acknowledgement(o, r, operation, attempt.id), attempt.reconciliation_required ? 202 : 200);
    });
  }
  function reconcileAttempt(o, r, actor, body, uuid, id) {
    return command(o, r, actor, `reconcile:${id}`, uuid, body, "orders.refund", operation => {
      fields(body, ["expected_order_version", "expected_return_version"]); versions(o, r, body);
      const attempt = r.attempts.find(a => a.id === id);
      demand(r.status === "received" && attempt?.reconciliation_required, 409, "INVALID_TRANSITION");
      resolve(o, r, attempt, actor, reconcile(o, r, attempt));
      return success(acknowledgement(o, r, operation, attempt.id), attempt.reconciliation_required ? 202 : 200);
    });
  }
  return { ledger, returns, commands, effects, now, stamp, records, current, expire, quantities, authorize, versions, eligible, quote,
    create, review, cancel, receipt, refund, reconcileAttempt, command, success, errorResult };
}
function snapshot(q) { const snapshot = structuredClone(q); delete snapshot.quote_token; return snapshot; }

export function referenceOrder({ id = 10517, customer = 901, now = Date.now(), currency = "SAR", country = "SA" } = {}) {
  const delivered = new Date(now - 86400000).toISOString();
  const riyadhDate = new Date(Date.parse(delivered) + 3 * 3600000).toISOString().slice(0, 10);
  return { order_id: id, order_number: `RF-${id}`, customer_id: customer, order_version: 1, country_code: country, currency,
    original_warehouse_id: country === "SA" ? 1 : 2, delivered_at: delivered,
    window_closes_at: new Date(Date.parse(`${riyadhDate}T00:00:00+03:00`) + 8 * 86400000).toISOString(),
    fulfillment_status: "delivered", payment_collected: true, financial_data_status: "available", paid_total: "700.00", paid_vat: "91.30", settlements: [],
    tender_reference: `synthetic-tender-${id}`, method: { kind: "original_payment", provider_label: "mada", masked_destination: "•••• 0000" },
    lines: [
      { order_line_id: 101, product_id: 31, name: "Synthetic X", image_url: null, variant: null, engraving_text: null, is_personalized: false,
        purchased_quantity: 5, delivered_quantity: 5, unit_price: "90.00", engraving_unit_amount: "0.00", allocated_discount: "45.00", paid_line_amount: "405.00", vat_rate: "0.15" },
      { order_line_id: 102, product_id: 32, name: "Synthetic Y", image_url: null, variant: null, engraving_text: "TEST", is_personalized: true,
        purchased_quantity: 2, delivered_quantity: 2, unit_price: "130.00", engraving_unit_amount: "20.00", allocated_discount: "30.00", paid_line_amount: "270.00", vat_rate: "0.15" },
    ], fees: { shipping: { amount: "25.00", vat_rate: "0.15" }, gift_wrap: { amount: "0.00", vat_rate: "0.15" }, cod_fee: { amount: "0.00", vat_rate: "0.15" } } };
}
