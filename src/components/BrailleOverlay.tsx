import { memo, useCallback, useMemo, useRef, useState } from "react";
import { maskToDots } from "../braille/cells";
import { useAppPrefs } from "../context/AppPrefsContext";
import type { BoundingBoxPercent, RecognizedLine, RecognizedWord } from "../types";

interface Props {
  image: string | null;
  width: number;
  height: number;
  lines: RecognizedLine[];
  words: RecognizedWord[];
  /** Paraula ressaltada (selecció, ratolí o lectura en veu alta). */
  highlightWord: number | null;
  onHoverWord: (w: number | null) => void;
  onSelectWord: (w: number) => void;
  onActivateWord: (w: number) => void;
  showDots: boolean;
  scanSweep: boolean;
}

// Posicions dels 6 punts dins la cel·la (fracció de la caixa): 1-2-3 a l'esquerra, 4-5-6 a la dreta.
const DOT_POS: Array<[number, number]> = [
  [0.3, 0.2],
  [0.3, 0.5],
  [0.3, 0.8],
  [0.7, 0.2],
  [0.7, 0.5],
  [0.7, 0.8],
];

interface FlatCell {
  key: string;
  line: number;
  index: number;
  mask: number;
  wordIndex: number | null;
  confidence: number | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

function toPx(b: BoundingBoxPercent, W: number, H: number) {
  return { x: (b.left / 100) * W, y: (b.top / 100) * H, w: (b.width / 100) * W, h: (b.height / 100) * H };
}

/** Capa de cel·les (memoritzada): només es torna a dibuixar si canvien les dades o la cel·la amb focus. */
const CellLayer = memo(function CellLayer({
  cells,
  focusKey,
  showDots,
  stroke,
  labelFor,
  onCellKey,
  onCellEnter,
  onCellClick,
  onCellFocus,
}: {
  cells: FlatCell[];
  focusKey: string | null;
  showDots: boolean;
  stroke: number;
  labelFor: (c: FlatCell) => string;
  onCellKey: (e: React.KeyboardEvent, c: FlatCell) => void;
  onCellEnter: (c: FlatCell) => void;
  onCellClick: (c: FlatCell) => void;
  onCellFocus: (c: FlatCell) => void;
}) {
  return (
    <g>
      {cells.map((c) => {
        const r = Math.max(Math.min(c.w, c.h) * 0.14, 1.5);
        const low = c.confidence !== null && c.confidence < 0.75;
        return (
          <g
            key={c.key}
            data-k={c.key}
            className={`ov-cell ${low ? "is-low" : ""}`}
            role="button"
            tabIndex={c.key === focusKey ? 0 : -1}
            aria-label={labelFor(c)}
            onKeyDown={(e) => onCellKey(e, c)}
            onMouseEnter={() => onCellEnter(c)}
            onClick={() => onCellClick(c)}
            onFocus={() => onCellFocus(c)}
          >
            <rect className="ov-cell-box" x={c.x} y={c.y} width={c.w} height={c.h} rx={Math.min(c.w, c.h) * 0.12} strokeWidth={stroke} />
            {showDots &&
              DOT_POS.map(([fx, fy], d) => {
                const on = (c.mask & (1 << d)) !== 0;
                return (
                  <circle
                    key={d}
                    className={on ? "ov-dot is-on" : "ov-dot"}
                    cx={c.x + fx * c.w}
                    cy={c.y + fy * c.h}
                    r={on ? r : r * 0.32}
                    strokeWidth={on ? stroke * 0.6 : 0}
                  />
                );
              })}
          </g>
        );
      })}
    </g>
  );
});

/**
 * Imatge original amb una capa SVG de cel·les Braille (viewBox = píxels de la imatge, de manera que
 * escala exactament amb la foto). Passar el ratolí o fer clic en una cel·la ressalta la paraula
 * corresponent del text; les fletxes permeten recórrer les cel·les amb el teclat.
 */
export const BrailleOverlay = memo(function BrailleOverlay(props: Props) {
  const { image, width: W, height: H, lines, words, highlightWord, onHoverWord, onSelectWord, onActivateWord, showDots, scanSweep } = props;
  const { t } = useAppPrefs();
  const svgRef = useRef<SVGSVGElement>(null);

  const cells = useMemo<FlatCell[]>(
    () =>
      lines.flatMap((l) =>
        l.cells
          .filter((c) => c.mask !== 0)
          .map((c) => ({ key: `${l.lineIndex}-${c.index}`, line: l.lineIndex, index: c.index, mask: c.mask, wordIndex: c.wordIndex, confidence: c.confidence, ...toPx(c.box, W, H) })),
      ),
    [lines, W, H],
  );
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const effectiveFocus = focusKey ?? cells[0]?.key ?? null;
  const stroke = Math.max(W, H) / 500;

  const wordBoxes = useMemo(() => {
    const map = new Map<number, { x: number; y: number; w: number; h: number }>();
    for (const c of cells) {
      if (c.wordIndex === null) continue;
      const b = map.get(c.wordIndex);
      if (!b) map.set(c.wordIndex, { x: c.x, y: c.y, w: c.w, h: c.h });
      else {
        const x2 = Math.max(b.x + b.w, c.x + c.w);
        const y2 = Math.max(b.y + b.h, c.y + c.h);
        b.x = Math.min(b.x, c.x);
        b.y = Math.min(b.y, c.y);
        b.w = x2 - b.x;
        b.h = y2 - b.y;
      }
    }
    return map;
  }, [cells]);

  const labelFor = useCallback(
    (c: FlatCell) =>
      t("studio.cellLabel", {
        line: c.line + 1,
        n: c.index + 1,
        dots: maskToDots(c.mask).split("").join(" "),
        word: c.wordIndex !== null ? words[c.wordIndex]?.text ?? "" : "",
      }),
    [t, words],
  );

  const focusCell = useCallback((key: string) => {
    setFocusKey(key);
    svgRef.current?.querySelector<SVGGElement>(`[data-k="${key}"]`)?.focus();
  }, []);

  const onCellKey = useCallback(
    (e: React.KeyboardEvent, c: FlatCell) => {
      const i = cells.findIndex((x) => x.key === c.key);
      let next: FlatCell | undefined;
      if (e.key === "ArrowRight") next = cells[i + 1];
      else if (e.key === "ArrowLeft") next = cells[i - 1];
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const target = c.line + (e.key === "ArrowDown" ? 1 : -1);
        const inLine = cells.filter((x) => x.line === target);
        next = inLine.reduce<FlatCell | undefined>((best, x) => (!best || Math.abs(x.x - c.x) < Math.abs(best.x - c.x) ? x : best), undefined);
      } else if (e.key === "Home") next = cells.find((x) => x.line === c.line);
      else if (e.key === "End") next = [...cells].reverse().find((x) => x.line === c.line);
      else if ((e.key === "Enter" || e.key === " ") && c.wordIndex !== null) {
        e.preventDefault();
        onActivateWord(c.wordIndex);
        return;
      } else return;
      e.preventDefault();
      if (next) focusCell(next.key);
    },
    [cells, focusCell, onActivateWord],
  );

  const onCellEnter = useCallback((c: FlatCell) => onHoverWord(c.wordIndex), [onHoverWord]);
  const onCellClick = useCallback((c: FlatCell) => c.wordIndex !== null && onSelectWord(c.wordIndex), [onSelectWord]);
  const onCellFocus = useCallback(
    (c: FlatCell) => {
      setFocusKey(c.key);
      if (c.wordIndex !== null) onSelectWord(c.wordIndex);
    },
    [onSelectWord],
  );

  const hl = highlightWord !== null ? wordBoxes.get(highlightWord) : undefined;
  const pad = stroke * 3;

  return (
    <figure className="overlay" style={{ aspectRatio: `${W} / ${H}` }}>
      {image ? (
        <img src={image} alt={t("studio.imageAlt", { cells: cells.length })} width={W} height={H} draggable={false} decoding="async" />
      ) : (
        <div className="overlay-placeholder" role="img" aria-label={t("studio.noImage")} />
      )}
      <svg ref={svgRef} className="overlay-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseLeave={() => onHoverWord(null)} aria-describedby="overlay-hint">
        <CellLayer
          cells={cells}
          focusKey={effectiveFocus}
          showDots={showDots}
          stroke={stroke}
          labelFor={labelFor}
          onCellKey={onCellKey}
          onCellEnter={onCellEnter}
          onCellClick={onCellClick}
          onCellFocus={onCellFocus}
        />
        {hl && (
          <rect className="ov-word-hl" x={hl.x - pad} y={hl.y - pad} width={hl.w + pad * 2} height={hl.h + pad * 2} rx={pad * 2} strokeWidth={stroke * 2.2} aria-hidden="true" />
        )}
      </svg>
      {scanSweep && <span className="overlay-sweep" aria-hidden="true" />}
      <figcaption id="overlay-hint" className="sr-only">
        {t("studio.overlayHint")}
      </figcaption>
    </figure>
  );
});
