import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePersistentState } from "../hooks/usePersistentState";
import { format, SPEECH_LANG, STRINGS, type StringKey } from "../i18n/strings";
import { DEFAULT_ENGINE, type EnginePreference } from "../services/config";
import { checkApiHealth } from "../services/obrService";
import type { BrailleGrade, Lang, ObrEngine } from "../types";

interface Prefs {
  lang: Lang;
  grade: BrailleGrade;
  engine: EnginePreference;
}

export type EngineStatus = ObrEngine | "checking";

interface AppPrefsValue extends Prefs {
  setLang: (lang: Lang) => void;
  setGrade: (grade: BrailleGrade) => void;
  setEngine: (engine: EnginePreference) => void;
  /** Motor que s'utilitzarà ara mateix. */
  engineStatus: EngineStatus;
  apiOnline: boolean | null;
  refreshEngine: () => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  speechLang: string;
}

const Ctx = createContext<AppPrefsValue | null>(null);

function initialLang(): Lang {
  const nav = typeof navigator !== "undefined" ? navigator.language.slice(0, 2) : "ca";
  return nav === "es" || nav === "en" ? nav : "ca";
}

export function AppPrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = usePersistentState<Prefs>("dotscan.prefs.v1", {
    lang: initialLang(),
    grade: 1,
    engine: DEFAULT_ENGINE,
  });
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setApiOnline(null);
    checkApiHealth(nonce > 0).then((ok) => alive && setApiOnline(ok));
    return () => {
      alive = false;
    };
  }, [nonce]);

  useEffect(() => {
    document.documentElement.lang = prefs.lang;
  }, [prefs.lang]);

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => format(STRINGS[prefs.lang][key] ?? key, vars),
    [prefs.lang],
  );

  const engineStatus: EngineStatus =
    prefs.engine === "mock" ? "mock" : prefs.engine === "api" ? "api" : apiOnline === null ? "checking" : apiOnline ? "api" : "mock";

  const value = useMemo<AppPrefsValue>(
    () => ({
      ...prefs,
      setLang: (lang) => setPrefs((p) => ({ ...p, lang })),
      setGrade: (grade) => setPrefs((p) => ({ ...p, grade })),
      setEngine: (engine) => setPrefs((p) => ({ ...p, engine })),
      engineStatus,
      apiOnline,
      refreshEngine: () => setNonce((n) => n + 1),
      t,
      speechLang: SPEECH_LANG[prefs.lang],
    }),
    [prefs, setPrefs, engineStatus, apiOnline, t],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppPrefs(): AppPrefsValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppPrefs fora d'AppPrefsProvider");
  return v;
}
