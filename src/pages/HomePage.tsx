import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, Camera, Sparkles } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Segmented } from "../components/controls";
import { ScanProgressPanel } from "../components/ScanProgressPanel";
import { ScanSummary } from "../components/ScanListItem";
import { UploadDropzone } from "../components/UploadDropzone";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { useHistory } from "../hooks/useHistory";
import { useScanFlow } from "../hooks/useScanFlow";
import { LANG_NAMES } from "../i18n/strings";
import type { BrailleGrade, Lang } from "../types";

const CameraScanner = lazy(() => import("./CameraScanner"));

const LANG_OPTIONS = (["ca", "es", "en"] as Lang[]).map((l) => ({ value: l, label: LANG_NAMES[l], lang: l }));

export default function HomePage() {
  const { t, lang, setLang, grade, setGrade } = useAppPrefs();
  const { motionEnabled } = useAccessibility();
  const history = useHistory();
  const scan = useScanFlow();
  const [cameraOpen, setCameraOpen] = useState(false);
  const recent = history.slice(0, 4);

  return (
    <div className="page home">
      <section className="hero card" aria-labelledby="page-title">
        <div className="hero-text">
          <h1 id="page-title" tabIndex={-1}>
            <span className="sr-only">{t("home.title")}. </span>
            <span aria-hidden="true">
              {t("home.hero1")}
              <span className="hl">{t("home.heroBraille")}</span>
              {t("home.hero2")}
              <span className="hl">{t("home.heroOcr")}</span>
            </span>
          </h1>
          <p className="hero-lead">{t("home.heroText")}</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="hero-cell">
            {[1, 4, 2, 5, 3, 6].map((d) => (
              <span key={d} className={`hero-dot ${[1, 2, 4, 5].includes(d) ? "on" : ""}`} />
            ))}
          </span>
          {motionEnabled && <span className="hero-scanline" />}
        </div>
      </section>

      <section className="actions" aria-label={t("home.title")}>
        <button type="button" className="action-card action-camera" disabled={scan.busy} onClick={() => setCameraOpen(true)} aria-describedby="camera-hint">
          <span className="action-icon" aria-hidden="true">
            <Camera className="icon" />
          </span>
          <span className="action-title">{t("home.camera")}</span>
          <span id="camera-hint" className="action-hint">
            {t("home.cameraHint")}
          </span>
        </button>
        <UploadDropzone onFile={(f) => scan.scanFile(f, "upload")} disabled={scan.busy} />
        <button type="button" className="action-card action-sample" disabled={scan.busy} onClick={scan.scanSample} aria-describedby="sample-hint">
          <span className="action-icon" aria-hidden="true">
            <Sparkles className="icon" />
          </span>
          <span className="action-title">{t("home.sample")}</span>
          <span id="sample-hint" className="action-hint">
            {t("home.sampleHint")}
          </span>
        </button>
      </section>

      {scan.busy && scan.progress && <ScanProgressPanel progress={scan.progress} onCancel={scan.cancel} />}
      {scan.error && (
        <p className="notice is-error" role="alert">
          {scan.error}
        </p>
      )}

      <section className="card options" aria-labelledby="options-title">
        <h2 id="options-title">{t("home.options")}</h2>
        <div className="options-grid">
          <Segmented label={t("home.lang")} value={lang} options={LANG_OPTIONS} onChange={setLang} />
          <Segmented<BrailleGrade>
            label={t("home.grade")}
            value={grade}
            onChange={setGrade}
            options={[
              { value: 1, label: t("grade.1"), hint: t("grade.1hint") },
              { value: 2, label: t("grade.2"), hint: t("grade.2hint") },
            ]}
          />
        </div>
        {grade === 2 && <p className="notice">{t("grade.2note")}</p>}
      </section>

      <section className="card recent" aria-labelledby="recent-title">
        <div className="section-head">
          <h2 id="recent-title">{t("home.recent")}</h2>
          {history.length > 0 && (
            <a className="link-more" href="#/history">
              {t("home.viewAll")} <ArrowRight aria-hidden="true" className="icon icon-sm" />
            </a>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="muted">{t("home.noRecent")}</p>
        ) : (
          <ul className="scan-list">
            <AnimatePresence initial={motionEnabled}>
              {recent.map((doc, i) => (
                <m.li
                  key={doc.id}
                  initial={motionEnabled ? { opacity: 0, y: 12 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06, type: "spring", stiffness: 380, damping: 32 }}
                >
                  <a className="scan-item" href={`#/scan/${encodeURIComponent(doc.id)}`}>
                    <ScanSummary doc={doc} />
                    <ArrowRight aria-hidden="true" className="icon chevron" />
                  </a>
                </m.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {cameraOpen && (
        <Suspense fallback={null}>
          <CameraScanner
            onClose={() => setCameraOpen(false)}
            onCapture={(file) => {
              setCameraOpen(false);
              scan.scanFile(file, "camera");
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
