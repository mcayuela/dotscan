import { AArrowDown, AArrowUp, ArrowLeft, Contrast, Copy, Download, Eye, Grid3x3, Trash2, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrailleOverlay } from "../components/BrailleOverlay";
import { Button, ConfidenceBadge } from "../components/controls";
import { ReaderControls } from "../components/ReaderControls";
import { ReaderText } from "../components/ReaderText";
import { formatDate } from "../components/ScanListItem";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { useHashRoute } from "../hooks/useHashRoute";
import { useHistory } from "../hooks/useHistory";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useSpeech } from "../hooks/useSpeech";
import { LANG_NAMES } from "../i18n/strings";
import { allWords } from "../services/documentBuilder";
import { downloadDocument } from "../services/exportService";
import { historyService } from "../services/historyService";
import { session } from "../services/session";
import { ttsService } from "../services/ttsService";
import type { ScanDocument } from "../types";

type Tab = "image" | "text";

let pendingStop: number | undefined;

export default function ReaderStudioPage({ id }: { id: string | null }) {
  const { t } = useAppPrefs();
  const history = useHistory();
  const doc = id ? history.find((d) => d.id === id) : history[0];

  if (!doc) {
    return (
      <div className="page studio">
        <h1 id="page-title" tabIndex={-1}>
          {t("studio.title")}
        </h1>
        <div className="card empty-state">
          <p>{id ? t("studio.notFound") : t("studio.empty")}</p>
          <a className="btn btn-primary btn-md" href="#/">
            <ArrowLeft aria-hidden="true" className="icon" /> {t("studio.back")}
          </a>
        </div>
      </div>
    );
  }
  return <Studio key={doc.id} doc={doc} />;
}

function Studio({ doc }: { doc: ScanDocument }) {
  const { t, lang: uiLang } = useAppPrefs();
  const { isAccessibleMode, settings, motionEnabled, announce } = useAccessibility();
  const speech = useSpeech();
  const [, navigate] = useHashRoute();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [tab, setTab] = useState<Tab>("text");
  const [hoverWord, setHoverWord] = useState<number | null>(null);
  const [selectedWord, setSelectedWord] = useState<number | null>(null);
  const [showBraille, setShowBraille] = useState(false);
  const [showDots, setShowDots] = useState(true);
  const [textScale, setTextScale] = useState(1);
  const [panelContrast, setPanelContrast] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sweep, setSweep] = useState(false);
  const words = useMemo(() => allWords(doc.lines), [doc.lines]);
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ image: null, text: null });

  const trackId = doc.id;
  const speakingWord = useMemo(() => {
    const s = speech.state;
    if (s.trackId !== trackId || s.status === "idle") return null;
    return words.find((w) => s.charIndex >= w.charStart && s.charIndex < Math.max(w.charEnd, w.charStart + 1))?.index ?? null;
  }, [speech.state, trackId, words]);

  const highlightWord = hoverWord ?? speakingWord ?? selectedWord;

  const play = useCallback(() => speech.read(doc.text, trackId, doc.lang), [speech, doc.text, doc.lang, trackId]);

  // Lectura automàtica en arribar d'un escaneig nou (només en mode accessible, si està activada).
  useEffect(() => {
    if (!session.consumePendingAutoRead(doc.id)) return;
    const done = t("scan.done", { lines: doc.lines.length, words: words.length });
    if (motionEnabled) setSweep(true);
    if (isAccessibleMode && settings.autoReadOnScan && speech.supported) {
      announce(done, { speak: false });
      speech.say(done);
      speech.read(doc.text, trackId, doc.lang, { interrupt: false });
    } else {
      announce(done);
    }
    // Només en muntar: és una acció única per a cada escaneig nou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // En sortir de l'estudi s'atura la lectura d'aquest document. L'aturada es difereix un instant
  // perquè el doble muntatge de StrictMode (desenvolupament) no talli la lectura automàtica.
  useEffect(() => {
    window.clearTimeout(pendingStop);
    return () => {
      pendingStop = window.setTimeout(() => {
        if (ttsService.getState().trackId === trackId) ttsService.stop();
      }, 0);
    };
  }, [trackId]);

  const activateWord = useCallback(
    (w: number) => {
      setSelectedWord(w);
      const word = words[w];
      if (word) speech.say(word.text, doc.lang);
    },
    [words, speech, doc.lang],
  );

  const moveCursor = useCallback(
    (w: number) => {
      setSelectedWord(w);
      const word = words[w];
      if (!word) return;
      if (isAccessibleMode && settings.speakAnnouncements) speech.say(word.text, doc.lang);
      else announce(word.text, { assertive: false, speak: false });
    },
    [words, isAccessibleMode, settings.speakAnnouncements, speech, doc.lang, announce],
  );

  const spell = () => {
    const w = selectedWord !== null ? words[selectedWord] : undefined;
    if (!w) {
      announce(t("studio.spellNone"), { speak: "force" });
      return;
    }
    speech.spell(w.text, doc.lang);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(doc.text);
      announce(t("studio.copied"));
    } catch {
      announce(t("studio.copyFail"));
    }
  };

  const download = (format: "txt" | "brf") => {
    const name = downloadDocument(doc, format);
    announce(t("studio.downloaded", { name }));
  };

  const remove = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      window.setTimeout(() => setConfirmDelete(false), 5000);
      return;
    }
    speech.stop();
    historyService.remove(doc.id);
    announce(t("studio.deleted"));
    navigate({ name: "history" });
  };

  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next: Tab = tab === "image" ? "text" : "image";
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const imagePanel = (
    <BrailleOverlay
      image={doc.image}
      width={doc.imageWidth}
      height={doc.imageHeight}
      lines={doc.lines}
      words={words}
      highlightWord={highlightWord}
      onHoverWord={setHoverWord}
      onSelectWord={setSelectedWord}
      onActivateWord={activateWord}
      showDots={showDots}
      scanSweep={sweep}
    />
  );

  const textPanel = (
    <div className={`reader-panel ${panelContrast ? "is-contrast" : ""}`}>
      <div className="quick-controls" role="group" aria-label={t("studio.views")}>
        <Button className="icon-btn" onClick={() => setTextScale((s) => Math.max(0.8, +(s - 0.1).toFixed(2)))} aria-label={t("studio.fontSmaller")} disabled={textScale <= 0.8}>
          <AArrowDown aria-hidden="true" className="icon" />
        </Button>
        <span className="scale-readout" aria-live="polite">
          {t("studio.textSize", { percent: Math.round(textScale * 100) })}
        </span>
        <Button className="icon-btn" onClick={() => setTextScale((s) => Math.min(2.4, +(s + 0.1).toFixed(2)))} aria-label={t("studio.fontLarger")} disabled={textScale >= 2.4}>
          <AArrowUp aria-hidden="true" className="icon" />
        </Button>
        {!isAccessibleMode && (
          <Button aria-pressed={panelContrast} onClick={() => setPanelContrast((v) => !v)}>
            <Contrast aria-hidden="true" className="icon" /> {t("studio.contrast")}
          </Button>
        )}
        <Button aria-pressed={showBraille} onClick={() => setShowBraille((v) => !v)}>
          <Eye aria-hidden="true" className="icon" /> {t("studio.showBraille")}
        </Button>
      </div>
      <ReaderText
        lines={doc.lines}
        words={words}
        lang={doc.lang}
        highlightWord={highlightWord}
        speakingWord={speakingWord}
        cursorWord={selectedWord}
        showBraille={showBraille}
        scale={textScale}
        onHoverWord={setHoverWord}
        onSelectWord={setSelectedWord}
        onActivateWord={activateWord}
        onCursorMove={moveCursor}
      />
    </div>
  );

  return (
    <div className="page studio">
      <header className="studio-head card">
        <div>
          <p className="eyebrow">{t("studio.title")}</p>
          <h1 id="page-title" tabIndex={-1} lang={doc.lang}>
            {doc.title}
          </h1>
          <p className="scan-meta">
            <time dateTime={new Date(doc.createdAt).toISOString()}>{formatDate(doc.createdAt, uiLang)}</time>
            <span className="tag" lang={doc.lang}>
              {LANG_NAMES[doc.lang]}
            </span>
            <span className="tag">{t(doc.grade === 2 ? "grade.2" : "grade.1")}</span>
            <span className="tag">{doc.engine === "api" ? t("engine.api") : t("engine.mock")}</span>
            <span className="tag">{(doc.durationMs / 1000).toFixed(1)} s</span>
            <ConfidenceBadge value={doc.confidence} />
          </p>
        </div>
        <div className="studio-head-actions">
          <Button onClick={copy}>
            <Copy aria-hidden="true" className="icon" /> {t("studio.copy")}
          </Button>
          <Button onClick={() => download("txt")} aria-label={t("studio.download", { format: "TXT" })}>
            <Download aria-hidden="true" className="icon" /> {t("studio.txt")}
          </Button>
          <Button onClick={() => download("brf")} aria-label={t("studio.download", { format: "BRF" })}>
            <Download aria-hidden="true" className="icon" /> {t("studio.brf")}
          </Button>
          <Button variant="danger" onClick={remove}>
            <Trash2 aria-hidden="true" className="icon" /> {confirmDelete ? t("history.confirmDelete") : t("studio.delete")}
          </Button>
        </div>
      </header>

      {doc.simulated && (
        <p className="notice is-warning">
          <TriangleAlert aria-hidden="true" className="icon" /> {t("studio.simulated")}
        </p>
      )}

      <section className="card" aria-label={t("studio.tools")}>
        <ReaderControls
          state={speech.state}
          trackId={trackId}
          supported={speech.supported}
          onPlay={play}
          onPause={speech.pause}
          onResume={speech.resume}
          onStop={speech.stop}
          onRepeat={() => {
            if (!speech.repeat()) play();
          }}
          onSpell={spell}
        />
      </section>

      {wide ? (
        <div className="studio-split">
          <section className="card studio-image" aria-labelledby="img-h">
            <div className="section-head">
              <h2 id="img-h">{t("studio.image")}</h2>
              <Button aria-pressed={showDots} onClick={() => setShowDots((v) => !v)} >
                <Grid3x3 aria-hidden="true" className="icon" /> {t("studio.showDots")}
              </Button>
            </div>
            {imagePanel}
          </section>
          <section className="card studio-text" aria-labelledby="txt-h">
            <h2 id="txt-h">{t("studio.text")}</h2>
            {textPanel}
          </section>
        </div>
      ) : (
        <section className="card studio-tabs">
          <div role="tablist" aria-label={t("studio.views")} className="tabs" onKeyDown={onTabKey}>
            {(["text", "image"] as Tab[]).map((k) => (
              <button
                key={k}
                ref={(el) => {
                  tabRefs.current[k] = el;
                }}
                role="tab"
                id={`tab-${k}`}
                aria-selected={tab === k}
                aria-controls={`panel-${k}`}
                tabIndex={tab === k ? 0 : -1}
                className={`tab ${tab === k ? "is-on" : ""}`}
                onClick={() => setTab(k)}
              >
                {k === "text" ? t("studio.text") : t("studio.image")}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tabpanel">
            {tab === "text" ? textPanel : imagePanel}
          </div>
        </section>
      )}
    </div>
  );
}
