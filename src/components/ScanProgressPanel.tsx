import { Check, Loader2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useAppPrefs } from "../context/AppPrefsContext";
import { SCAN_STAGES, type ScanProgress } from "../services/obrService";
import { Button } from "./controls";

export function ScanProgressPanel({ progress, onCancel }: { progress: ScanProgress; onCancel: () => void }) {
  const { t } = useAppPrefs();
  const percent = Math.round(progress.progress * 100);
  const current = SCAN_STAGES.indexOf(progress.stage);
  const ref = useRef<HTMLElement>(null);
  // En mòbil el panell pot quedar fora de la vista: el portem a la pantalla en començar.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <section ref={ref} className="scan-progress card" aria-labelledby="scan-progress-title">
      <div className="scan-progress-head">
        <h2 id="scan-progress-title">{t("scan.progress", { percent })}</h2>
        <Button variant="ghost" onClick={onCancel}>
          <X aria-hidden="true" className="icon" /> {t("scan.cancel")}
        </Button>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% · ${t(`scan.stage.${progress.stage}`)}`}
        aria-labelledby="scan-progress-title"
      >
        <span className="progress-fill" style={{ transform: `scaleX(${progress.progress})` }} />
      </div>
      <ol className="stage-list">
        {SCAN_STAGES.map((s, i) => {
          const status = i < current ? "done" : i === current ? "active" : "todo";
          return (
            <li key={s} className={`stage is-${status}`} aria-current={status === "active" ? "step" : undefined}>
              <span className="stage-icon" aria-hidden="true">
                {status === "done" ? <Check className="icon" /> : status === "active" ? <Loader2 className="icon spin" /> : <span className="stage-dot" />}
              </span>
              {t(`scan.stage.${s}`)}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
