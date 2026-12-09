import { CaseSensitive, Pause, Play, Repeat, Square } from "lucide-react";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import type { TtsState } from "../services/ttsService";
import { Button, RangeField, Waveform } from "./controls";

interface Props {
  state: TtsState;
  trackId: string;
  supported: boolean;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRepeat: () => void;
  onSpell: () => void;
}

export function ReaderControls(p: Props) {
  const { t } = useAppPrefs();
  const { settings, update } = useAccessibility();
  const mine = p.state.trackId === p.trackId;
  const speaking = mine && p.state.status === "speaking";
  const paused = mine && p.state.status === "paused";

  return (
    <div className="reader-controls" role="group" aria-label={t("studio.tools")}>
      <div className="player">
        {speaking ? (
          <Button variant="primary" size="lg" onClick={p.onPause} disabled={!p.supported}>
            <Pause aria-hidden="true" className="icon" /> {t("studio.pause")}
          </Button>
        ) : (
          <Button variant="primary" size="lg" onClick={paused ? p.onResume : p.onPlay} disabled={!p.supported}>
            <Play aria-hidden="true" className="icon" /> {paused ? t("studio.resume") : t("studio.read")}
          </Button>
        )}
        <Waveform active={speaking} />
        <div className="player-secondary">
          <Button onClick={p.onStop} disabled={!p.supported || !(speaking || paused)}>
            <Square aria-hidden="true" className="icon" /> {t("studio.stop")}
          </Button>
          <Button onClick={p.onRepeat} disabled={!p.supported}>
            <Repeat aria-hidden="true" className="icon" /> {t("studio.repeat")}
          </Button>
          <Button onClick={p.onSpell} disabled={!p.supported}>
            <CaseSensitive aria-hidden="true" className="icon" /> {t("studio.spell")}
          </Button>
        </div>
      </div>
      {!p.supported && <p className="notice">{t("voice.unsupported")}</p>}
      <div className="sliders">
        <RangeField label={t("studio.rate")} value={settings.rate} min={0.75} max={2} step={0.05} onChange={(rate) => update({ rate })} format={(v) => `${v.toFixed(2)}×`} />
        <RangeField label={t("studio.pitch")} value={settings.pitch} min={0.5} max={2} step={0.05} onChange={(pitch) => update({ pitch })} format={(v) => v.toFixed(2)} />
      </div>
    </div>
  );
}
