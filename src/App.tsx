import { useEffect, useMemo, useRef, useState } from "react";
import { scanBraille } from "./api";
import { translateBraille } from "./braille/translate";
import { AccessibilityControls, type A11ySettings } from "./components/AccessibilityControls";
import { ImageInput } from "./components/ImageInput";
import { ImageOverlay, type OverlayMode } from "./components/ImageOverlay";
import { LanguageSelector } from "./components/LanguageSelector";
import { TextPanel } from "./components/TextPanel";
import { prepareImage, type PreparedImage } from "./imageUtils";
import { speak, speechSupported, stopSpeaking } from "./speech";
import type { Lang, ScanLine, ScanResult } from "./types";

const MODES: Array<{ value: OverlayMode; label: string }> = [
  { value: "detected", label: "Detectat" },
  { value: "translated", label: "Traduït" },
  { value: "braille", label: "Braille" },
];

const DEFAULT_COLORS = { background: "#ffffff", highlight: "#ffd400" };

export default function App() {
  const [lang, setLang] = useState<Lang>("ca");
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [scanLang, setScanLang] = useState<Lang>("ca");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<OverlayMode>("translated");
  const [opacity, setOpacity] = useState(0.8);
  const [selected, setSelected] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const [a11y, setA11y] = useState<A11ySettings>({ enabled: false, ...DEFAULT_COLORS });
  const [a11yOpen, setA11yOpen] = useState(false);

  const abort = useRef<AbortController | null>(null);

  // Allibera la URL de la foto anterior i atura la veu en desmuntar.
  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image.url);
    };
  }, [image]);
  useEffect(() => () => stopSpeaking(), []);

  // Si l'usuari canvia d'idioma després de processar, retraduïm en local el Braille ja detectat
  // (no es torna a llançar cap detecció: això només passa en prémer "Processa").
  const lines: ScanLine[] = useMemo(() => {
    if (!scan) return [];
    return lang === scanLang
      ? scan.lines
      : scan.lines.map((l) => ({ ...l, text: translateBraille(l.brailleUnicode, lang) }));
  }, [scan, lang, scanLang]);

  const fullText = useMemo(() => lines.map((l) => l.text).join("\n"), [lines]);
  const selectedLine = lines.find((l) => l.lineIndex === selected) ?? null;

  const colors = a11y.enabled ? a11y : DEFAULT_COLORS;

  const onFile = async (file: File) => {
    abort.current?.abort();
    stopSpeaking();
    setSpeaking(false);
    setError(null);
    setScan(null);
    setSelected(null);
    try {
      setImage(await prepareImage(file));
    } catch (e) {
      setImage(null);
      setError(e instanceof Error ? e.message : "No s'ha pogut carregar la imatge.");
    }
  };

  const process = async () => {
    if (!image || busy) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError(null);
    setSelected(null);
    try {
      const result = await scanBraille(image.blob, lang, ctrl.signal);
      setScan(result);
      setScanLang(lang);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setScan(null);
      setError(e instanceof Error ? e.message : "Error desconegut en processar la imatge.");
    } finally {
      if (abort.current === ctrl) setBusy(false);
    }
  };

  const read = (text: string) => {
    setSpeaking(true);
    speak(text, lang, () => setSpeaking(false));
  };
  const stop = () => {
    stopSpeaking();
    setSpeaking(false);
  };

  return (
    <div
      className={`app ${a11y.enabled ? "a11y-on" : ""}`}
      style={a11y.enabled ? ({ "--a11y-bg": a11y.background, "--a11y-hl": a11y.highlight } as React.CSSProperties) : undefined}
    >
      <header className="header">
        <img src="/logo.png" alt="" className="logo" />
        <h1>DotScan</h1>
        <AccessibilityControls
          settings={a11y}
          onChange={setA11y}
          settingsOpen={a11yOpen}
          onSettingsOpenChange={setA11yOpen}
          opacity={opacity}
          onOpacityChange={setOpacity}
        />
      </header>

      <main className="layout">
        <section className="panel image-panel">
          <LanguageSelector value={lang} onChange={setLang} />
          <ImageInput onFile={onFile} disabled={busy} />

          {image && (
            <>
              <button type="button" className="btn primary" onClick={process} disabled={busy}>
                {busy ? "Processant…" : scan ? "Torna a processar" : "Processa la foto"}
              </button>

              <ImageOverlay
                imageUrl={image.url}
                width={image.width}
                height={image.height}
                lines={lines}
                mode={mode}
                opacity={opacity}
                colors={colors}
                selected={selected}
                onSelect={setSelected}
              />
            </>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!image && !error && <p className="hint">Fes o puja una foto d'un text en Braille i prem «Processa».</p>}
          {scan && lines.length > 0 && lang !== scanLang && (
            <p className="hint">
              Has canviat d'idioma: el text s'ha retraduït sense diccionari. Prem «Torna a processar» per
              a la millor lectura en aquest idioma.
            </p>
          )}
          {scan && lines.length === 0 && (
            <p className="hint">No s'ha detectat cap línia de Braille. Prova amb una foto més nítida i ben il·luminada.</p>
          )}
        </section>

        <section className="panel side-panel">
          {lines.length > 0 && (
            <>
              <div className="field">
                <span id="mode-label" className="label">Mostra damunt la foto</span>
                <div className="segmented" role="radiogroup" aria-labelledby="mode-label">
                  {MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.value}
                      className={mode === m.value ? "on" : ""}
                      onClick={() => setMode(m.value)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span className="label">Opacitat de la capa ({Math.round(opacity * 100)}%)</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                />
              </label>

              <div className="selected-line" aria-live="polite">
                {selectedLine ? (
                  <>
                    <span className="label">Línia {selectedLine.lineIndex + 1}</span>
                    <p className="big">{selectedLine.text || "—"}</p>
                    <p className="braille">{selectedLine.brailleUnicode}</p>
                    <button
                      type="button"
                      className="btn"
                      disabled={!speechSupported || speaking}
                      onClick={() => read(selectedLine.text)}
                    >
                      🔊 Llegeix la línia
                    </button>
                  </>
                ) : (
                  <p className="hint">Toca una línia sobre la foto per veure-la en gran.</p>
                )}
              </div>
            </>
          )}

          <TextPanel text={fullText} speaking={speaking} onSpeak={() => read(fullText)} onStop={stop} />
        </section>
      </main>
    </div>
  );
}
