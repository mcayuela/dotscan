import { ImageUp } from "lucide-react";
import { useRef, useState } from "react";
import { useAppPrefs } from "../context/AppPrefsContext";

/** Zona d'arrossegar i deixar anar + selector de fitxers. És un botó real: Intro/Espai obren el selector. */
export function UploadDropzone({ onFile, disabled }: { onFile: (f: File) => void; disabled?: boolean }) {
  const { t } = useAppPrefs();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (files: FileList | null | undefined) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  return (
    <div
      className={`dropzone ${over ? "is-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
    >
      <button type="button" className="action-card action-upload" disabled={disabled} onClick={() => input.current?.click()} aria-describedby="upload-hint">
        <span className="action-icon" aria-hidden="true">
          <ImageUp className="icon" />
        </span>
        <span className="action-title">{over ? t("home.dropHere") : t("home.upload")}</span>
        <span id="upload-hint" className="action-hint">
          {t("home.uploadHint")}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
