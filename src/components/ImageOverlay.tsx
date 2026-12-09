import { contrastColor } from "../color";
import { brailleToDotsNotation } from "../braille/cells";
import type { ScanLine } from "../types";

export type OverlayMode = "detected" | "translated" | "braille";

export interface OverlayColors {
  /** Fons de les caixes de text. */
  background: string;
  /** Color de la línia seleccionada. */
  highlight: string;
}

interface Props {
  imageUrl: string;
  width: number;
  height: number;
  lines: ScanLine[];
  mode: OverlayMode;
  opacity: number;
  colors: OverlayColors;
  selected: number | null;
  onSelect: (lineIndex: number | null) => void;
}

export function lineLabel(line: ScanLine, mode: OverlayMode): string {
  if (mode === "translated") return line.text;
  if (mode === "braille") return line.brailleUnicode;
  return brailleToDotsNotation(line.brailleUnicode); // "detectat": punts de cada cel·la
}

/**
 * La foto amb una capa SVG a sobre. El viewBox és el de la imatge en píxels, de manera que
 * les caixes en % i el text escalen sempre amb la foto, en PC i en mòbil.
 */
export function ImageOverlay({ imageUrl, width, height, lines, mode, opacity, colors, selected, onSelect }: Props) {
  return (
    <div className="overlay-wrap">
      <img src={imageUrl} alt="Foto del text en Braille" width={width} height={height} draggable={false} />
      <svg
        className="overlay-svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        onClick={() => onSelect(null)}
      >
        {lines.map((line) => {
          const b = line.boundingBoxPercent;
          const x = (b.left / 100) * width;
          const y = (b.top / 100) * height;
          const w = (b.width / 100) * width;
          const h = (b.height / 100) * height;
          const isSel = selected === line.lineIndex;
          const fill = isSel ? colors.highlight : colors.background;
          const label = lineLabel(line, mode);
          const fontSize = Math.max(h * 0.8, 4);
          return (
            <g
              key={line.lineIndex}
              opacity={isSel ? 1 : opacity}
              className="overlay-line"
              role="button"
              tabIndex={0}
              aria-label={`Línia ${line.lineIndex + 1}: ${line.text}`}
              aria-pressed={isSel}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(isSel ? null : line.lineIndex);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(isSel ? null : line.lineIndex);
                }
              }}
            >
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={h * 0.15}
                fill={fill}
                stroke={isSel ? "#000" : "none"}
                strokeWidth={Math.max(width / 400, 2)}
              />
              <text
                x={x}
                y={y + h / 2}
                dominantBaseline="central"
                fontSize={fontSize}
                textLength={label ? w : undefined}
                lengthAdjust="spacingAndGlyphs"
                fill={contrastColor(fill)}
                xmlSpace="preserve"
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
