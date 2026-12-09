"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { uploadReturnEvidence, removeReturnEvidence, readReturnEvidence } from "../api/return-evidence-client";
import type { ReturnEvidence } from "../api/partial-return-dto";
import { ApiError } from "@/lib/api/api-error";

type Upload = { key: string; file: File; progress: number; state: "pending" | "failed" | "ready" | "removing"; evidence?: ReturnEvidence; deleteKey: string };
export function ReturnEvidenceInput({ order, line, disabled, onChange, onSessionLoss }: { order: string; line: number; disabled: boolean; onChange: (ids: number[], unresolved: boolean) => void; onSessionLoss: () => void }) {
  const t = useTranslations("Account.partialReturns"), locale = useLocale();
  const [uploads, setUploads] = useState<Upload[]>([]), [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const state = useRef<Upload[]>([]), alive = useRef(true), controllers = useRef(new Set<AbortController>()), urls = useRef(new Set<string>());
  const notify = useRef(onChange);
  useEffect(() => { notify.current = onChange; }, [onChange]);
  useEffect(() => { alive.current = true; const pending = controllers.current, resources = urls.current; return () => { alive.current = false; pending.forEach(c => c.abort()); resources.forEach(url => URL.revokeObjectURL(url)); }; }, []);
  function update(rows: Upload[]) { if (!alive.current) return; state.current = rows; setUploads(rows); notify.current(rows.flatMap(row => row.evidence ? [row.evidence.id] : []), rows.some(row => row.state !== "ready")); }
  function checkSession(error: unknown) { if (error instanceof ApiError && [401, 403].includes(error.status)) onSessionLoss(); }
  async function upload(row: Upload) {
    const controller = new AbortController(); controllers.current.add(controller);
    update(state.current.map(r => r.key === row.key ? { ...r, state: "pending" } : r));
    try {
      const evidence = await uploadReturnEvidence(locale, order, line, row.file, row.key, progress => update(state.current.map(r => r.key === row.key ? { ...r, progress } : r)), controller.signal);
      if (evidence.order_line_id !== line || evidence.state !== "uploaded") throw new Error("uploadFailed");
      update(state.current.map(r => r.key === row.key ? { ...r, state: "ready", evidence } : r));
    } catch (error) { checkSession(error); update(state.current.map(r => r.key === row.key ? { ...r, state: "failed" } : r)); }
    finally { controllers.current.delete(controller); }
  }
  async function remove(row: Upload) {
    if (!row.evidence) { update(state.current.filter(r => r.key !== row.key)); return; }
    update(state.current.map(r => r.key === row.key ? { ...r, state: "removing" } : r));
    try { await removeReturnEvidence(locale, order, row.evidence.id, row.deleteKey); update(state.current.filter(r => r.key !== row.key)); }
    catch (error) { checkSession(error); setError("removeFailed"); update(state.current.map(r => r.key === row.key ? { ...r, state: "ready" } : r)); }
  }
  async function preview(row: Upload, download = false) {
    if (!row.evidence) return;
    try {
      const { blob, data } = await readReturnEvidence(locale, order, row.evidence.id);
      if (!alive.current) return;
      const url = URL.createObjectURL(blob); urls.current.add(url);
      if (!download && data.preview_supported) { if (previewUrl) { URL.revokeObjectURL(previewUrl); urls.current.delete(previewUrl); } setPreviewUrl(url); return; }
      const link = document.createElement("a"); link.href = url; link.download = `return-evidence.${data.media_type.split("/")[1]}`; link.click();
      // Keep the object alive until the browser has consumed the download.
      setTimeout(() => { URL.revokeObjectURL(url); urls.current.delete(url); }, 1000);
    } catch (error) { checkSession(error); setError("previewFailed"); }
  }
  return <div className="space-y-3">
    <label className="block type-body-sm" htmlFor={`evidence-${line}`}>{t("photos")}</label>
    <input id={`evidence-${line}`} type="file" accept="image/jpeg,image/png,image/heic,.heic" multiple disabled={disabled || uploads.length >= 4} aria-describedby={`evidence-help-${line}`} onChange={event => {
      const files = Array.from(event.target.files ?? []); event.target.value = ""; setError("");
      if (state.current.length + files.length > 4 || files.some(file => file.size > 5000000 || file.size === 0 || !(["image/jpeg", "image/png", "image/heic"].includes(file.type) || (!file.type && /\.heic$/i.test(file.name))))) { setError("fileLimit"); return; }
      const rows = files.map(file => ({ key: crypto.randomUUID(), deleteKey: crypto.randomUUID(), file, progress: 0, state: "pending" as const })); update([...state.current, ...rows]); rows.forEach(row => void upload(row));
    }} className="w-full rounded-md border border-gray-200 p-3 type-body-sm file:me-3" />
    <p id={`evidence-help-${line}`} className="type-caption text-gray-500">{t("photoHelp")}</p>
    {uploads.map((row, index) => <div key={row.key} className="space-y-2 rounded-md bg-gray-50 p-3 type-body-sm">
      <span>{t("photoNumber", { number: index + 1 })}</span>
      {row.state === "pending" ? <><progress className="w-full" value={row.progress} max={100} aria-label={t("uploading")} /><span role="status">{row.progress === 100 ? t("processingUpload") : t("uploading")}</span></> : null}
      {row.state === "failed" ? <><p role="alert">{t("uploadFailed")}</p><Button type="button" variant="outline" disabled={disabled} onClick={() => void upload(row)}>{t("retry")}</Button></> : null}
      {row.evidence ? <><p>{row.evidence.preview_supported ? t("uploaded") : t("heicFallback")}</p>{row.evidence.preview_supported ? <Button type="button" variant="outline" disabled={disabled} onClick={() => void preview(row)}>{t("preview")}</Button> : null}<Button type="button" variant="outline" disabled={disabled} onClick={() => void preview(row, true)}>{t("download")}</Button></> : null}
      <Button type="button" variant="ghost" disabled={disabled || row.state === "pending" || row.state === "removing"} onClick={() => void remove(row)}>{t("remove")}</Button>
    </div>)}
    {previewUrl ? <div><Image src={previewUrl} alt={t("preview")} width={240} height={240} unoptimized className="max-w-full rounded-md object-contain" /><Button type="button" variant="ghost" onClick={() => { URL.revokeObjectURL(previewUrl); urls.current.delete(previewUrl); setPreviewUrl(null); }}>{t("closePreview")}</Button></div> : null}
    {error ? <p role="alert" className="type-body-sm text-red-600">{t(error)}</p> : null}
  </div>;
}
