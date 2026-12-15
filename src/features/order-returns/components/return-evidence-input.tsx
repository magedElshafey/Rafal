"use client";
import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { validPhoto } from "../api/laravel-returns";

function Photo({ file, remove }: { file: File; remove: () => void }) {
  const t = useTranslations("Account.partialReturns");
  const [preview, setPreview] = useState<{ url: string; file: File } | null>(
    null,
  );
  const url = preview?.file === file ? preview.url : "";
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <li className="space-y-2">
      <span>{file.name}</span>
      {!url && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setPreview({ url: URL.createObjectURL(file), file })}
        >
          {t("preview")}
        </Button>
      )}
      {url &&
        (/\.heic$/i.test(file.name) || file.type === "image/heic" ? (
          <a href={url} download={file.name}>
            {t("download")}
          </a>
        ) : (
          <Image
            src={url}
            alt={file.name}
            width={120}
            height={120}
            unoptimized
          />
        ))}
      <Button type="button" variant="ghost" onClick={remove}>
        {t("remove")}
      </Button>
    </li>
  );
}
export function ReturnEvidenceInput({
  files,
  required,
  onChange,
}: {
  files: File[];
  required: boolean;
  onChange: (files: File[]) => void;
}) {
  const hintId = useId();
  const missing = required && files.length === 0;
  const t = useTranslations("Account.partialReturns"),
    [invalid, setInvalid] = useState(false);
  return (
    <div>
      <label className="block space-y-2">
        {t("photos")}
        <input
          type="file"
          aria-invalid={missing || invalid}
          aria-describedby={missing ? hintId : undefined}
          multiple
          accept="image/jpeg,image/png,image/heic,.heic"
          onChange={(event) => {
            const next = [...files, ...Array.from(event.target.files ?? [])];
            event.target.value = "";
            const bad = next.length > 4 || next.some((f) => !validPhoto(f));
            setInvalid(bad);
            if (!bad) onChange(next);
          }}
        />
      </label>
      <p className="type-caption">{t("photoHelp")}</p>
      {missing && (
        <p id={hintId} role="status">
          {t("reasonPhotoRequired")}
        </p>
      )}
      {invalid && <p role="alert">{t("fileLimit")}</p>}
      <ul>
        {files.map((file, index) => (
          <Photo
            key={file.name + index}
            file={file}
            remove={() => {
              setInvalid(false);
              onChange(files.filter((_, i) => i !== index));
            }}
          />
        ))}
      </ul>
    </div>
  );
}
