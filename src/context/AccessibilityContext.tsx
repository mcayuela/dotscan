import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { usePersistentState } from "../hooks/usePersistentState";
import { playCue, vibrate, type Cue } from "../services/audioCues";
import { ttsService } from "../services/ttsService";
import { useAppPrefs } from "./AppPrefsContext";

export type ContrastTheme = "yellow-black" | "dark-hc" | "light-hc";
export const CONTRAST_THEMES: ContrastTheme[] = ["yellow-black", "dark-hc", "light-hc"];

export interface A11ySettings {
  accessibleMode: boolean;
  theme: ContrastTheme;
  /** Escala del text triada per l'usuari (1 = 100%). */
  fontScale: number;
  voiceURI: string | null;
  rate: number;
  pitch: number;
  autoReadOnScan: boolean;
  readOnFocus: boolean;
  readOnHover: boolean;
  speakAnnouncements: boolean;
  soundCues: boolean;
  haptics: boolean;
  reduceMotion: boolean;
}

export const DEFAULT_A11Y: A11ySettings = {
  accessibleMode: false,
  theme: "yellow-black",
  fontScale: 1,
  voiceURI: null,
  rate: 1,
  pitch: 1,
  autoReadOnScan: true,
  readOnFocus: true,
  readOnHover: false,
  speakAnnouncements: true,
  soundCues: true,
  haptics: true,
  reduceMotion: false,
};

/** Escala mínima del text en mode accessible (WCAG baixa visió). */
export const ACCESSIBLE_MIN_SCALE = 1.3;

interface AnnounceOptions {
  /** aria-live assertive (per defecte) o polite. */
  assertive?: boolean;
  /** "auto": parla si el mode accessible i els anuncis per veu estan activats. "force": sempre. */
  speak?: "auto" | "force" | false;
}

interface A11yValue {
  settings: A11ySettings;
  update: (patch: Partial<A11ySettings>) => void;
  isAccessibleMode: boolean;
  toggleAccessibleMode: () => void;
  /** Escala efectiva aplicada a l'arrel. */
  fontScale: number;
  /** Animacions decoratives permeses (ni mode accessible ni prefers-reduced-motion). */
  motionEnabled: boolean;
  announce: (message: string, opts?: AnnounceOptions) => void;
  cue: (cue: Cue) => void;
}

const Ctx = createContext<A11yValue | null>(null);

// ───────────── Nom accessible d'un element (per a la lectura en rebre el focus) ─────────────

const INTERACTIVE = 'a[href],button,input,select,textarea,summary,[role="button"],[role="link"],[role="tab"],[role="radio"],[role="switch"],[role="checkbox"],[role="menuitem"],[role="option"],[tabindex]:not([tabindex="-1"])';

/** Text visible d'un element, amb espais entre blocs i sense les parts aria-hidden. */
function textOf(el: Element | null): string {
  if (!el) return "";
  const parts: string[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('[aria-hidden="true"]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  while (walker.nextNode()) parts.push(walker.currentNode.nodeValue ?? "");
  return parts.join(" ").replace(/\s+/g, " ").replace(/\s([.,:;])/g, "$1").trim();
}

export function accessibleName(el: HTMLElement, t: ReturnType<typeof useAppPrefs>["t"]): string {
  if (el.dataset.speak) return el.dataset.speak;
  let name = el.getAttribute("aria-label") ?? "";
  if (!name) {
    const ids = el.getAttribute("aria-labelledby");
    if (ids) name = ids.split(/\s+/).map((id) => textOf(document.getElementById(id))).join(" ");
  }
  if (!name && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
    name = Array.from(el.labels ?? []).map(textOf).join(" ") || ("placeholder" in el ? el.placeholder : "");
  }
  if (!name) name = textOf(el) || el.title || "";
  name = name.slice(0, 160);

  const parts = [name];
  if (el instanceof HTMLInputElement && (el.type === "range" || el.type === "text" || el.type === "search")) {
    if (el.value && !name.includes(el.value)) parts.push(el.value);
  }
  if (el instanceof HTMLSelectElement) parts.push(el.selectedOptions[0]?.text ?? "");
  const pressed = el.getAttribute("aria-pressed");
  const checked = el.getAttribute("aria-checked") ?? (el instanceof HTMLInputElement && el.type === "checkbox" ? String(el.checked) : null);
  if (pressed) parts.push(pressed === "true" ? t("state.on") : t("state.off"));
  else if (checked) {
    const role = el.getAttribute("role");
    parts.push(checked === "true" ? (role === "radio" ? t("state.selected") : t("state.on")) : role === "radio" ? "" : t("state.off"));
  } else if (el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-current") === "page") {
    parts.push(t("state.selected"));
  }
  return parts.filter(Boolean).join(", ");
}

// ─────────────────────────────────── Proveïdor ───────────────────────────────────

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const { t, speechLang } = useAppPrefs();
  const [settings, setSettings] = usePersistentState<A11ySettings>("dotscan.a11y.v1", DEFAULT_A11Y);
  const prefersReduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [assertiveMsg, setAssertiveMsg] = useState("");
  const [politeMsg, setPoliteMsg] = useState("");
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const isAccessibleMode = settings.accessibleMode;
  const fontScale = isAccessibleMode ? Math.max(settings.fontScale, ACCESSIBLE_MIN_SCALE) : settings.fontScale;
  const motionEnabled = !isAccessibleMode && !prefersReduced && !settings.reduceMotion;

  // Aplica el mode a l'arrel del document: tot el CSS reacciona a aquests atributs.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mode = isAccessibleMode ? "accessible" : "standard";
    root.dataset.theme = isAccessibleMode ? settings.theme : "brand";
    root.dataset.motion = motionEnabled ? "on" : "off";
    root.style.setProperty("--font-scale", String(fontScale));
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", isAccessibleMode ? (settings.theme === "light-hc" ? "#ffffff" : "#000000") : "#fcc91e");
  }, [isAccessibleMode, settings.theme, motionEnabled, fontScale]);

  const update = useCallback((patch: Partial<A11ySettings>) => setSettings((s) => ({ ...s, ...patch })), [setSettings]);

  const speakUi = useCallback(
    (text: string) => {
      const s = settingsRef.current;
      ttsService.speak(text, { lang: speechLang, voiceURI: s.voiceURI, rate: s.rate, pitch: s.pitch });
    },
    [speechLang],
  );

  const announce = useCallback(
    (message: string, opts: AnnounceOptions = {}) => {
      const set = opts.assertive === false ? setPoliteMsg : setAssertiveMsg;
      // Buidem i tornem a escriure perquè els lectors de pantalla repeteixin missatges iguals.
      set("");
      window.setTimeout(() => set(message), 40);
      const s = settingsRef.current;
      const mode = opts.speak ?? "auto";
      if (mode === "force" || (mode === "auto" && s.accessibleMode && s.speakAnnouncements)) speakUi(message);
    },
    [speakUi],
  );

  const cue = useCallback((c: Cue) => {
    const s = settingsRef.current;
    if (s.soundCues) playCue(c);
    if (s.haptics) vibrate(c);
  }, []);

  const toggleAccessibleMode = useCallback(() => {
    const next = !settingsRef.current.accessibleMode;
    setSettings((s) => ({ ...s, accessibleMode: next }));
    cue("click");
    // En desactivar-lo també es diu en veu alta: qui no hi veu ha de saber què ha passat.
    announce(next ? t("a11y.enabledMsg") : t("a11y.disabledMsg"), { speak: next ? "auto" : "force" });
  }, [setSettings, cue, announce, t]);

  // Drecera global Alt + A (per codi de tecla: a macOS Alt+A escriu "å").
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyA") {
        e.preventDefault();
        toggleAccessibleMode();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleAccessibleMode]);

  // Lectura automàtica dels controls en rebre el focus / en passar-hi el ratolí.
  useEffect(() => {
    if (!isAccessibleMode || !settings.speakAnnouncements) return;
    let timer = 0;
    let lastEl: Element | null = null;
    let lastPointer = 0;
    const onPointer = () => {
      lastPointer = performance.now();
    };
    const read = (el: HTMLElement, delay: number) => {
      if (el === lastEl) return;
      lastEl = el;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const text = accessibleName(el, t);
        if (text) speakUi(text);
      }, delay);
    };
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (!settingsRef.current.readOnFocus || !el?.matches?.(INTERACTIVE) || el.dataset.noSpeak !== undefined) return;
      // Un clic també dona el focus: aquí només llegim el focus que arriba amb el teclat.
      if (performance.now() - lastPointer < 400) return;
      read(el, 90);
    };
    const onOver = (e: MouseEvent) => {
      if (!settingsRef.current.readOnHover) return;
      const el = (e.target as HTMLElement)?.closest?.(INTERACTIVE) as HTMLElement | null;
      if (el && el.dataset.noSpeak === undefined) read(el, 350);
    };
    const onOut = () => {
      lastEl = null;
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("mouseover", onOver);
    document.addEventListener("focusout", onOut);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("focusout", onOut);
    };
  }, [isAccessibleMode, settings.speakAnnouncements, speakUi, t]);

  const value = useMemo<A11yValue>(
    () => ({ settings, update, isAccessibleMode, toggleAccessibleMode, fontScale, motionEnabled, announce, cue }),
    [settings, update, isAccessibleMode, toggleAccessibleMode, fontScale, motionEnabled, announce, cue],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {politeMsg}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {assertiveMsg}
      </div>
    </Ctx.Provider>
  );
}

export function useAccessibility(): A11yValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAccessibility fora d'AccessibilityProvider");
  return v;
}
