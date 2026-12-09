import { RefreshCw, Trash2, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, RangeField, Segmented, Switch } from "../components/controls";
import { CONTRAST_THEMES, useAccessibility, type ContrastTheme } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { useSpeech, useVoices } from "../hooks/useSpeech";
import { LANG_NAMES, SPEECH_LANG } from "../i18n/strings";
import type { EnginePreference } from "../services/config";
import { historyService } from "../services/historyService";

const THEME_SWATCH: Record<ContrastTheme, [string, string]> = {
  "yellow-black": ["#000000", "#FFD60A"],
  "dark-hc": ["#000000", "#FFFFFF"],
  "light-hc": ["#FFFFFF", "#000000"],
};

export default function SettingsPage() {
  const { t, lang, engine, setEngine, apiOnline, refreshEngine } = useAppPrefs();
  const { settings, update, isAccessibleMode, toggleAccessibleMode, announce } = useAccessibility();
  const speech = useSpeech();
  const voices = useVoices();
  const [confirmClear, setConfirmClear] = useState(false);

  const langVoices = useMemo(() => {
    const prefix = lang.toLowerCase();
    return voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(prefix));
  }, [voices, lang]);

  const clear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    speech.stop();
    historyService.clear();
    setConfirmClear(false);
    announce(t("data.cleared"));
  };

  return (
    <div className="page settings">
      <h1 id="page-title" tabIndex={-1}>
        {t("settings.title")}
      </h1>

      <section className="card" aria-labelledby="s-mode">
        <h2 id="s-mode">{t("settings.mode")}</h2>
        <Switch label={`${t("a11y.toggle")} (${t("a11y.shortcut")})`} checked={isAccessibleMode} onChange={toggleAccessibleMode} description={t("settings.modeHint")} />
      </section>

      <section className="card" aria-labelledby="s-display">
        <h2 id="s-display">{t("settings.display")}</h2>
        <Segmented<ContrastTheme>
          label={t("settings.theme")}
          value={settings.theme}
          onChange={(theme) => update({ theme })}
          options={CONTRAST_THEMES.map((th) => ({
            value: th,
            speak: t(`theme.${th}`),
            label: (
              <span className="theme-option">
                <span className="theme-swatch" aria-hidden="true" style={{ background: THEME_SWATCH[th][0], color: THEME_SWATCH[th][1] }}>
                  Aa
                </span>
                {t(`theme.${th}`)}
              </span>
            ),
          }))}
        />
        <RangeField
          label={t("settings.fontScale")}
          value={settings.fontScale}
          min={1}
          max={2}
          step={0.05}
          onChange={(fontScale) => update({ fontScale })}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        <Switch label={t("settings.reduceMotion")} checked={settings.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} />
      </section>

      <section className="card" aria-labelledby="s-voice">
        <h2 id="s-voice">{t("settings.voice")}</h2>
        {!speech.supported ? (
          <p className="notice">{t("voice.unsupported")}</p>
        ) : (
          <>
            <div className="field">
              <label htmlFor="voice-select" className="field-label">
                {t("settings.voiceSelect", { lang: LANG_NAMES[lang] })}
              </label>
              <select id="voice-select" value={settings.voiceURI ?? ""} onChange={(e) => update({ voiceURI: e.target.value || null })}>
                <option value="">
                  {t("voice.auto")} ({SPEECH_LANG[lang]})
                </option>
                {langVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} · {v.lang}
                    {v.localService ? "" : " ☁"}
                  </option>
                ))}
              </select>
              {langVoices.length === 0 && <p className="muted">{t("voice.none")}</p>}
            </div>
            <div className="sliders">
              <RangeField label={t("studio.rate")} value={settings.rate} min={0.75} max={2} step={0.05} onChange={(rate) => update({ rate })} format={(v) => `${v.toFixed(2)}×`} />
              <RangeField label={t("studio.pitch")} value={settings.pitch} min={0.5} max={2} step={0.05} onChange={(pitch) => update({ pitch })} format={(v) => v.toFixed(2)} />
            </div>
            <Button onClick={() => speech.say(t("voice.sample"))}>
              <Volume2 aria-hidden="true" className="icon" /> {t("voice.test")}
            </Button>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="s-auto">
        <h2 id="s-auto">{t("settings.autoread")}</h2>
        <p className="muted">{t("settings.autoNote")}</p>
        <Switch label={t("settings.autoReadOnScan")} checked={settings.autoReadOnScan} onChange={(autoReadOnScan) => update({ autoReadOnScan })} />
        <Switch label={t("settings.speakAnnouncements")} checked={settings.speakAnnouncements} onChange={(speakAnnouncements) => update({ speakAnnouncements })} />
        <Switch label={t("settings.readOnFocus")} checked={settings.readOnFocus} onChange={(readOnFocus) => update({ readOnFocus })} />
        <Switch label={t("settings.readOnHover")} checked={settings.readOnHover} onChange={(readOnHover) => update({ readOnHover })} />
        <p className="notice">{t("settings.srNote")}</p>
      </section>

      <section className="card" aria-labelledby="s-feedback">
        <h2 id="s-feedback">{t("settings.feedback")}</h2>
        <Switch label={t("settings.soundCues")} checked={settings.soundCues} onChange={(soundCues) => update({ soundCues })} />
        <Switch label={t("settings.haptics")} checked={settings.haptics} onChange={(haptics) => update({ haptics })} />
      </section>

      <section className="card" aria-labelledby="s-engine">
        <h2 id="s-engine">{t("settings.engine")}</h2>
        <Segmented<EnginePreference>
          label={t("settings.engine")}
          hideLabel
          value={engine}
          onChange={setEngine}
          options={[
            { value: "auto", label: t("engine.auto") },
            { value: "mock", label: t("engine.mockOpt") },
            { value: "api", label: t("engine.apiOpt") },
          ]}
        />
        <p className="engine-status" role="status">
          {t("engine.status", { status: apiOnline === null ? t("engine.checking") : apiOnline ? t("engine.online") : t("engine.offline") })}
        </p>
        <Button onClick={refreshEngine}>
          <RefreshCw aria-hidden="true" className="icon" /> {t("engine.recheck")}
        </Button>
      </section>

      <section className="card" aria-labelledby="s-data">
        <h2 id="s-data">{t("settings.data")}</h2>
        <p className="muted">{t("data.storage")}</p>
        <Button variant="danger" onClick={clear}>
          <Trash2 aria-hidden="true" className="icon" /> {confirmClear ? t("data.confirm") : t("data.clear")}
        </Button>
      </section>
    </div>
  );
}
