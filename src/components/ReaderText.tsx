import { memo, useCallback, useId } from "react";
import { useAppPrefs } from "../context/AppPrefsContext";
import type { RecognizedLine, RecognizedWord } from "../types";
import { ConfidenceBadge } from "./controls";

interface Props {
  lines: RecognizedLine[];
  words: RecognizedWord[];
  lang: string;
  highlightWord: number | null;
  speakingWord: number | null;
  cursorWord: number | null;
  showBraille: boolean;
  scale: number;
  onHoverWord: (w: number | null) => void;
  onSelectWord: (w: number) => void;
  onActivateWord: (w: number) => void;
  onCursorMove: (w: number) => void;
}

/**
 * Text reconegut. Per als lectors de pantalla és text normal (paràgrafs amb l'idioma correcte);
 * amb el focus al bloc, les fletxes recorren les paraules i Intro les llegeix.
 */
export const ReaderText = memo(function ReaderText(p: Props) {
  const { t } = useAppPrefs();
  const hintId = useId();

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!p.words.length) return;
      const cur = p.cursorWord ?? -1;
      let next = -1;
      if (e.key === "ArrowRight") next = Math.min(cur + 1, p.words.length - 1);
      else if (e.key === "ArrowLeft") next = Math.max(cur - 1, 0);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const line = cur >= 0 ? p.words[cur].lineIndex : 0;
        const target = line + (e.key === "ArrowDown" ? 1 : -1);
        next = p.words.find((w) => w.lineIndex === target)?.index ?? cur;
      } else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = p.words.length - 1;
      else if ((e.key === "Enter" || e.key === " ") && cur >= 0) {
        e.preventDefault();
        p.onActivateWord(cur);
        return;
      } else return;
      e.preventDefault();
      if (next >= 0) p.onCursorMove(next);
    },
    [p],
  );

  return (
    <div
      className="reader-text"
      style={{ "--reader-scale": p.scale } as React.CSSProperties}
      tabIndex={0}
      aria-label={t("studio.textLabel")}
      aria-describedby={hintId}
      onKeyDown={onKeyDown}
      onMouseLeave={() => p.onHoverWord(null)}
      lang={p.lang}
    >
      <span id={hintId} className="sr-only" lang={undefined}>
        {t("studio.wordsHint")}
      </span>
      {p.lines.map((line) => (
        <div key={line.lineIndex} className="reader-line">
          <p className="reader-line-text">
            {line.words.map((w, i) => {
              const cls = [
                "word",
                w.index === p.highlightWord && "is-hl",
                w.index === p.speakingWord && "is-speaking",
                w.index === p.cursorWord && "is-cursor",
                w.confidence !== null && w.confidence < 0.75 && "is-low",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <span key={w.index}>
                  {i > 0 && " "}
                  <span
                    className={cls}
                    data-word={w.index}
                    onMouseEnter={() => p.onHoverWord(w.index)}
                    onClick={() => p.onSelectWord(w.index)}
                    onDoubleClick={() => p.onActivateWord(w.index)}
                  >
                    {w.text}
                  </span>
                </span>
              );
            })}
          </p>
          {p.showBraille && (
            <p className="reader-line-braille" aria-hidden="true">
              {line.braille}
            </p>
          )}
          <span className="reader-line-meta">
            <span className="sr-only">{t("studio.lineConf")}: </span>
            <ConfidenceBadge value={line.confidence} compact />
          </span>
        </div>
      ))}
    </div>
  );
});
