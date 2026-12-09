import { Camera, FileImage, Sparkles } from "lucide-react";
import { memo } from "react";
import { useAppPrefs } from "../context/AppPrefsContext";
import { LANG_NAMES } from "../i18n/strings";
import type { ScanDocument } from "../types";
import { ConfidenceBadge } from "./controls";

const SOURCE_ICON = { camera: Camera, upload: FileImage, sample: Sparkles } as const;

export function formatDate(ts: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(ts);
}

/** Capçalera reutilitzable d'un escaneig (miniatura, títol, data i etiquetes). */
export const ScanSummary = memo(function ScanSummary({ doc, headingLevel = 3 }: { doc: ScanDocument; headingLevel?: 2 | 3 }) {
  const { t, lang } = useAppPrefs();
  const Icon = SOURCE_ICON[doc.source];
  const H = `h${headingLevel}` as "h2" | "h3";
  return (
    <div className="scan-summary">
      <span className="thumb" aria-hidden="true">
        {doc.thumbnail ? <img src={doc.thumbnail} alt="" width={64} height={64} loading="lazy" decoding="async" /> : <Icon className="icon" />}
      </span>
      <span className="scan-summary-text">
        <H className="scan-title" lang={doc.lang}>
          {doc.title}
        </H>
        <span className="scan-meta">
          <time dateTime={new Date(doc.createdAt).toISOString()}>{formatDate(doc.createdAt, lang)}</time>
          <span className="tag" lang={doc.lang}>
            {LANG_NAMES[doc.lang]}
          </span>
          <span className="tag">
            <Icon aria-hidden="true" className="icon icon-sm" /> {t(`source.${doc.source}`)}
          </span>
          <ConfidenceBadge value={doc.confidence} compact />
        </span>
      </span>
    </div>
  );
});
