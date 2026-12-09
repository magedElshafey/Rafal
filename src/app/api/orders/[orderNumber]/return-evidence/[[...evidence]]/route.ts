import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { returnFailure, returnRequest } from "@/features/order-returns/server/partial-returns.server";
import { parseReturnEvidence, unwrapReturn } from "@/features/order-returns/api/partial-return-dto";

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
type Context = { params: Promise<{ orderNumber: string; evidence?: string[] }> };
async function handle(request: Request, { params }: Context) {
  const { orderNumber, evidence = [] } = await params;
  const locale = request.headers.get("Accept-Language");
  const read = request.method === "GET";
  if (!locale || !hasLocale(routing.locales, locale) || (!read && request.headers.get("origin") !== new URL(request.url).origin)) return Response.json({ ok: false, code: "UNAUTHENTICATED" }, { status: 403, headers: privateHeaders });
  const tail = evidence.join("/");
  if (tail && !/^\d+(?:\/content)?$/.test(tail) || (request.method === "POST" && tail) || (request.method === "DELETE" && !/^\d+$/.test(tail))) return new Response(null, { status: 400, headers: privateHeaders });
  try {
    const key = request.headers.get("Idempotency-Key");
    if (!read && (!key || !/^[\da-f-]{36}$/i.test(key))) return new Response(null, { status: 400, headers: privateHeaders });
    let body: FormData | undefined;
    if (request.method === "POST") {
      if (Number(request.headers.get("content-length")) > 5016384) return Response.json({ ok: false, code: "UPLOAD_TOO_LARGE" }, { status: 413, headers: privateHeaders });
      // Bound streamed multipart input too; Content-Length is not trusted.
      const reader = request.body?.getReader(); const chunks: Uint8Array[] = []; let size = 0;
      if (!reader) throw new Error("Missing file");
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 5016384) { await reader.cancel(); return Response.json({ ok: false, code: "UPLOAD_TOO_LARGE" }, { status: 413, headers: privateHeaders }); } chunks.push(value); }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      body = await new Response(bytes, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
      if ([...body.keys()].some(k => !["file", "order_line_id", "purpose"].includes(k)) || body.get("purpose") !== "customer_request") throw new Error("Invalid upload");
    }
    const content = tail.endsWith("/content");
    const result = await returnRequest(locale, orderNumber, `return-evidence${tail ? `/${tail}` : ""}`, {
      method: request.method as "GET" | "POST" | "DELETE", body, signal: request.signal, timeoutMs: 30000,
      headers: key ? { "Idempotency-Key": key } : {}, ...(content ? { responseType: "blob" as const } : {}),
    });
    if (content) {
      const blob = result as Blob;
      if (!["image/jpeg", "image/png", "image/heic"].includes(blob.type)) throw new Error("Invalid evidence media");
      return new Response(blob, { headers: { ...privateHeaders, "Content-Type": blob.type, "Content-Disposition": `${blob.type === "image/heic" ? "attachment" : "inline"}; filename="return-evidence.${blob.type.split("/")[1]}"` } });
    }
    return Response.json({ ok: true, data: request.method === "DELETE" ? null : parseReturnEvidence(unwrapReturn(result)) }, { headers: privateHeaders });
  } catch (error) { const failure = returnFailure(error); return Response.json(failure, { status: failure.status || 503, headers: privateHeaders }); }
}
export { handle as GET, handle as POST, handle as DELETE };
