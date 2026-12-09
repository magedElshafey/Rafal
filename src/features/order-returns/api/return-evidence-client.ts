import type { Locale } from "next-intl";
import { parseReturnEvidence } from "./partial-return-dto";
import { ApiError } from "@/lib/api/api-error";

export function evidencePath(order: string, id?: number, content = false) { return `/api/orders/${encodeURIComponent(order)}/return-evidence${id ? `/${id}${content ? "/content" : ""}` : ""}`; }
export function uploadReturnEvidence(locale: Locale, order: string, line: number, file: File, key: string, progress: (value: number) => void, signal: AbortSignal) {
  return new Promise<ReturnType<typeof parseReturnEvidence>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort(); signal.addEventListener("abort", abort, { once: true });
    xhr.open("POST", evidencePath(order)); xhr.timeout = 30000;
    xhr.setRequestHeader("Accept-Language", locale); xhr.setRequestHeader("Idempotency-Key", key);
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)); };
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error("uploadFailed"));
    xhr.onload = () => { try { if (xhr.status >= 400) throw new ApiError({ status: xhr.status, message: "uploadFailed" }); const result = JSON.parse(xhr.responseText); if (!result.ok) throw new Error("uploadFailed"); resolve(parseReturnEvidence(result.data)); } catch (error) { reject(error); } };
    const body = new FormData(); body.set("order_line_id", String(line)); body.set("purpose", "customer_request");
    // Some browsers omit HEIC's MIME type; the backend still verifies the signature.
    body.set("file", !file.type && /\.heic$/i.test(file.name) ? new File([file], file.name, { type: "image/heic" }) : file);
    if (signal.aborted) { reject(new Error("uploadFailed")); return; }
    xhr.send(body);
  });
}
export async function removeReturnEvidence(locale: Locale, order: string, id: number, key: string) {
  const response = await fetch(evidencePath(order, id), { method: "DELETE", cache: "no-store", headers: { "Accept-Language": locale, "Idempotency-Key": key } });
  if (!response.ok) throw new ApiError({ status: response.status, message: "removeFailed" });
}
export async function readReturnEvidence(locale: Locale, order: string, id: number) {
  const headers = { "Accept-Language": locale };
  const metadata = await fetch(evidencePath(order, id), { headers, cache: "no-store" });
  if (!metadata.ok) throw new ApiError({ status: metadata.status, message: "previewFailed" });
  const data = parseReturnEvidence((await metadata.json()).data);
  if (data.id !== id) throw new Error("previewFailed");
  const response = await fetch(evidencePath(order, id, true), { headers, cache: "no-store" });
  if (!response.ok) throw new ApiError({ status: response.status, message: "previewFailed" });
  return { data, blob: await response.blob() };
}
