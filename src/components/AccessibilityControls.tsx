import { useEffect, useRef } from "react";

export interface A11ySettings {
  enabled: boolean;
  highlight: string;
  background: string;
}

interface Props {
  settings: A11ySettings;
  onChange: (s: A11ySettings) => void;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  opacity: number;
  onOpacityChange: (o: number) => void;
}

const PersonIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
    <circle cx="12" cy="5" r="2.4" />
    <path d="M12 8.2c-2.6 0-5.2.6-6.4 1l.5 1.9c1.1-.4 2.6-.7 3.9-.8v3.6l-1.6 6.7 1.9.5 1.8-6.1h1.8l1.8 6.1 1.9-.5-1.6-6.7v-3.6c1.3.1 2.8.4 3.9.8l.5-1.9c-1.2-.4-3.8-1-6.4-1z" />
  </svg>
);

const GearIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
    <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
  </svg>
);

/**
 * Botó de persona (activa el mode baixa visió) amb l'engranatge enganxat al costat.
 * L'engranatge obre un panell amb color de ressaltat, color de fons i opacitat.
 */
export function AccessibilityControls({
  settings,
  onChange,
  settingsOpen,
  onSettingsOpenChange,
  opacity,
  onOpacityChange,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onSettingsOpenChange(false);
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onSettingsOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [settingsOpen, onSettingsOpenChange]);

  const toggle = () => {
    const enabled = !settings.enabled;
    onChange({ ...settings, enabled });
    if (!enabled) onSettingsOpenChange(false);
  };

  return (
    <div className="a11y" ref={ref}>
      <div className="a11y-group">
        <button
          type="button"
          className={`a11y-btn ${settings.enabled ? "on" : ""}`}
          aria-pressed={settings.enabled}
          aria-label="Mode d'accessibilitat per a baixa visió"
          title="Accessibilitat (baixa visió)"
          onClick={toggle}
        >
          <PersonIcon />
        </button>
        {settings.enabled && (
          <button
            type="button"
            className={`a11y-btn gear ${settingsOpen ? "on" : ""}`}
            aria-expanded={settingsOpen}
            aria-controls="a11y-panel"
            aria-label="Configuració d'accessibilitat"
            title="Configuració"
            onClick={() => onSettingsOpenChange(!settingsOpen)}
          >
            <GearIcon />
          </button>
        )}
      </div>

      {settings.enabled && settingsOpen && (
        <div className="a11y-panel" id="a11y-panel" role="dialog" aria-label="Configuració d'accessibilitat">
          <label>
            Color de ressaltat
            <input
              type="color"
              value={settings.highlight}
              onChange={(e) => onChange({ ...settings, highlight: e.target.value })}
            />
          </label>
          <label>
            Color de fons
            <input
              type="color"
              value={settings.background}
              onChange={(e) => onChange({ ...settings, background: e.target.value })}
            />
          </label>
          <label>
            Opacitat ({Math.round(opacity * 100)}%)
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={opacity}
              onChange={(e) => onOpacityChange(Number(e.target.value))}
            />
          </label>
        </div>
      )}
    </div>
  );
}
