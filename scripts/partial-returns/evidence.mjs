import { createHash } from "node:crypto";
import { demand, fields, textValid, REASONS } from "./domain.mjs";

export function createEvidenceStore(domain) {
  const files = new Map(); let nextId = 801;
  const metadata = row => Object.fromEntries(["id", "order_id", "order_line_id", "return_id", "purpose", "condition", "media_type", "size_bytes", "state", "preview_supported"].map(k => [k, row[k]]));
  function cleanup() {
    for (const row of files.values()) if (row.state === "uploaded" && domain.now() >= row.expires) row.bytes = null;
  }
  function permitted(row, o, actor) {
    domain.authorize(o, actor);
    demand(row?.order_id === o.order_id, 404, "EVIDENCE_NOT_FOUND");
    if (row.state === "uploaded") {
      demand(row.session === actor.session, 404, "EVIDENCE_NOT_FOUND");
      if (row.purpose === "warehouse_receipt") domain.authorize(o, actor, "returns.receive");
    } else if (actor.kind !== "staff") demand(row.purpose === "customer_request", 404, "EVIDENCE_NOT_FOUND");
    else if (!actor.permissions.some(p => ["returns.manage", "orders.refund"].includes(p))) {
      domain.authorize(o, actor, "returns.receive");
      const r = domain.returns.get(row.return_id), l = r?.lines.find(l => l.order_line_id === row.order_line_id);
      demand(l?.approved_quantity > 0, 404, "EVIDENCE_NOT_FOUND");
    }
  }
  function read(id, o, actor) {
    const row = files.get(id); permitted(row, o, actor); cleanup();
    demand(row.bytes, 410, "EVIDENCE_EXPIRED"); return row;
  }
  async function upload(request, o, actor) {
    const type = request.headers["content-type"] ?? "";
    demand(/^multipart\/form-data;/.test(type), 400, "INVALID_REQUEST");
    const length = Number(request.headers["content-length"]);
    demand(!length || length <= 5100000, 413, "UPLOAD_TOO_LARGE", "file");
    const chunks = []; let size = 0;
    for await (const chunk of request) { size += chunk.length; demand(size <= 5100000, 413, "UPLOAD_TOO_LARGE", "file"); chunks.push(chunk); }
    const bytes = Buffer.concat(chunks);
    // Native multipart parsing, still bounded before allocation/decoding. Reject part encodings.
    demand(!/content-transfer-encoding:/i.test(bytes.toString("latin1")), 400, "INVALID_REQUEST", "file");
    let form;
    try { form = await new Response(bytes, { headers: { "Content-Type": type } }).formData(); } catch { demand(false, 400, "INVALID_REQUEST"); }
    const parts = [...form.keys()];
    demand(new Set(parts).size === parts.length, 400, "INVALID_REQUEST");
    const warehouse = form.get("purpose") === "warehouse_receipt";
    const allowed = ["order_line_id", "purpose", "file", ...(warehouse ? ["return_id", "condition"] : [])];
    demand(parts.length === allowed.length && parts.every(p => allowed.includes(p)), 400, "INVALID_REQUEST");
    const lineId = Number(form.get("order_line_id")), returnId = warehouse ? Number(form.get("return_id")) : null;
    const purpose = form.get("purpose"), condition = warehouse ? form.get("condition") : null;
    demand(["customer_request", "warehouse_receipt"].includes(purpose), 422, "INVALID_ATTACHMENT");
    domain.authorize(o, actor, warehouse ? "returns.receive" : "customer");
    demand(o.lines.some(l => l.order_line_id === lineId), 422, "INVALID_ATTACHMENT", "order_line_id");
    if (warehouse) {
      const r = domain.returns.get(returnId);
      demand(r?.order_id === o.order_id && ["approved", "partially_approved"].includes(r.status) && r.lines.some(l => l.order_line_id === lineId && l.approved_quantity > 0) && ["damaged", "nonmatching"].includes(condition), 422, "INVALID_ATTACHMENT");
    }
    const file = form.get("file");
    demand(file && typeof file.arrayBuffer === "function" && file.size > 0, 422, "INVALID_ATTACHMENT", "file");
    demand(file.size <= 5000000, 413, "UPLOAD_TOO_LARGE", "file");
    const content = Buffer.from(await file.arrayBuffer());
    const jpeg = content.length >= 4 && content.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    const png = content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const heic = content.length >= 16 && content.toString("ascii", 4, 8) === "ftyp" && ["heic", "heix", "hevc", "hevx"].includes(content.toString("ascii", 8, 12));
    const media = jpeg ? "image/jpeg" : png ? "image/png" : heic ? "image/heic" : null;
    demand(media && media === file.type, 415, "UNSUPPORTED_MEDIA_TYPE", "file");
    const fingerprint = { lineId, returnId, purpose, condition, media, digest: createHash("sha256").update(content).digest("hex") };
    return domain.command(o, null, actor, "evidence-upload", request.headers["idempotency-key"], fingerprint, warehouse ? "returns.receive" : "customer", () => {
      cleanup();
      const active = [...files.values()].filter(f => f.bytes);
      demand(active.filter(f => f.session === actor.session && f.order_id === o.order_id && f.order_line_id === lineId && f.purpose === purpose && f.return_id === returnId).length < 4, 422, "INVALID_ATTACHMENT", "file", lineId);
      demand(active.reduce((n, f) => n + f.size_bytes, 0) + content.length <= 64000000 && active.filter(f => f.session === actor.session && f.state === "uploaded").reduce((n, f) => n + f.size_bytes, 0) + content.length <= 20000000, 429, "UPLOAD_QUOTA_EXCEEDED");
      const row = { id: nextId++, order_id: o.order_id, order_line_id: lineId, return_id: returnId, purpose, condition, media_type: media, size_bytes: content.length,
        state: "uploaded", preview_supported: media !== "image/heic", bytes: content, session: actor.session, expires: domain.now() + 86400000 };
      files.set(row.id, row); return domain.success(metadata(row), 201);
    });
  }
  function validate(o, actor, r, line, index, purpose) {
    const path = `lines.${index}`, warehouse = purpose === "warehouse_receipt";
    const bindings = warehouse ? line.evidence : [{ evidence_ids: line.evidence_ids, condition: null }];
    demand(Array.isArray(bindings) && bindings.length <= 2, 422, "INVALID_ATTACHMENT", path, line.order_line_id);
    const ids = [], conditions = new Set();
    for (const binding of bindings) {
      if (warehouse) {
        fields(binding, ["condition", "evidence_ids", "note"], `${path}.evidence`);
        demand(["damaged", "nonmatching"].includes(binding.condition) && !conditions.has(binding.condition) && line[`${binding.condition}_quantity`] > 0 && textValid(binding.note, 500, true), 422, "INVALID_ATTACHMENT", `${path}.evidence`, line.order_line_id);
        conditions.add(binding.condition);
      }
      demand(Array.isArray(binding.evidence_ids), 422, "INVALID_ATTACHMENT", `${path}.evidence_ids`, line.order_line_id);
      if (warehouse) demand(binding.evidence_ids.length > 0, 422, "REQUIRED_EVIDENCE_MISSING", `${path}.evidence`, line.order_line_id);
      for (const id of binding.evidence_ids) {
        const row = read(id, o, actor);
        demand(row.state === "uploaded" && row.session === actor.session && row.order_line_id === line.order_line_id && row.purpose === purpose && row.condition === binding.condition && row.return_id === (r?.id ?? null), 422, "INVALID_ATTACHMENT", `${path}.evidence_ids`, line.order_line_id);
        ids.push(id);
      }
    }
    demand(ids.length <= 4 && new Set(ids).size === ids.length, 422, "INVALID_ATTACHMENT", `${path}.evidence_ids`, line.order_line_id);
    if (warehouse) demand(["damaged", "nonmatching"].every(c => !line[`${c}_quantity`] || conditions.has(c)), 422, "REQUIRED_EVIDENCE_MISSING", `${path}.evidence`, line.order_line_id);
    else if (REASONS.slice(0, 3).includes(line.reason_code)) demand(ids.length > 0, 422, "REQUIRED_EVIDENCE_MISSING", `${path}.evidence_ids`, line.order_line_id);
  }
  function attach(r, warehouse = false) {
    const ids = warehouse ? r.receipt_evidence.flatMap(e => e.evidence_ids) : r.lines.flatMap(l => l.evidence_ids);
    for (const id of ids) Object.assign(files.get(id), { state: "attached", return_id: r.id });
  }
  function remove(id, o, actor, uuid) {
    // Authorization is rechecked before replay; deleted records retain only scope metadata.
    const row = files.get(id); permitted(row, o, actor);
    demand(row.session === actor.session, 404, "EVIDENCE_NOT_FOUND");
    return domain.command(o, null, actor, `evidence-delete:${id}`, uuid, {}, row.purpose === "warehouse_receipt" ? "returns.receive" : "customer", () => {
      demand(row.state === "uploaded", 409, "EVIDENCE_ALREADY_ATTACHED");
      row.bytes = null; return domain.success({ evidence_id: id, deleted: true });
    });
  }
  return { files, metadata, read, upload, validate, attach, remove };
}
