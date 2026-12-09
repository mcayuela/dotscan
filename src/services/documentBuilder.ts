import { charToMask, maskToChar } from "../braille/cells";
import { translateBraille } from "../braille/translate";
import type { BoundingBoxPercent, BrailleCell, Lang, RecognizedLine, RecognizedWord } from "../types";

/** Línia en brut tal com surt d'un motor OBR (real o simulat). */
export interface RawLine {
  lineIndex: number;
  braille: string;
  box: BoundingBoxPercent;
  /** Caixa de cada cel·la; si falta, es reparteix la línia a parts iguals. */
  cellBoxes?: BoundingBoxPercent[];
  cellConfidences?: Array<number | null>;
  /** Text ja traduït pel backend (amb correcció lèxica). S'aprofita si encaixa paraula per paraula. */
  text?: string;
}

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function evenCellBox(box: BoundingBoxPercent, i: number, n: number): BoundingBoxPercent {
  const w = box.width / Math.max(n, 1);
  return { top: box.top, height: box.height, left: box.left + i * w, width: w };
}

/**
 * Converteix les línies en brut en línies amb cel·les i paraules enllaçades, de manera que
 * cada cel·la sap a quina paraula del text pertany (i al revés). La traducció es fa paraula
 * per paraula amb el traductor propi; si el backend ja ha donat un text amb el mateix
 * nombre de paraules, es fa servir el seu (inclou la correcció amb lèxic).
 */
export function buildLines(raw: RawLine[], lang: Lang): { lines: RecognizedLine[]; text: string; confidence: number | null } {
  const lines: RecognizedLine[] = [];
  const allConf: number[] = [];
  let wordCounter = 0;
  let charOffset = 0;

  raw.forEach((r, li) => {
    const chars = Array.from(r.braille);
    const masks = chars.map((ch) => {
      const m = charToMask(ch);
      return m === null ? 0 : m & 0x3f;
    });

    // Segments de cel·les no buides = paraules Braille.
    const segments: Array<{ start: number; end: number }> = [];
    let start = -1;
    masks.forEach((m, i) => {
      if (m !== 0 && start < 0) start = i;
      if (m === 0 && start >= 0) {
        segments.push({ start, end: i });
        start = -1;
      }
    });
    if (start >= 0) segments.push({ start, end: masks.length });

    const backendWords = r.text?.trim() ? r.text.trim().split(/\s+/) : [];
    const useBackend = backendWords.length === segments.length;

    const cells: BrailleCell[] = masks.map((mask, i) => ({
      index: i,
      mask,
      box: r.cellBoxes?.[i] ?? evenCellBox(r.box, i, masks.length),
      confidence: r.cellConfidences?.[i] ?? null,
      wordIndex: null,
    }));

    const words: RecognizedWord[] = [];
    let lineText = "";
    segments.forEach((seg, si) => {
      const braille = masks.slice(seg.start, seg.end).map(maskToChar).join("");
      const text = useBackend ? backendWords[si] : translateBraille(braille, lang);
      if (lineText) lineText += " ";
      const charStart = charOffset + lineText.length;
      lineText += text;
      const confs: number[] = [];
      for (let i = seg.start; i < seg.end; i++) {
        cells[i].wordIndex = wordCounter;
        const c = cells[i].confidence;
        if (c !== null) confs.push(c);
      }
      allConf.push(...confs);
      words.push({
        index: wordCounter++,
        lineIndex: li,
        text,
        braille,
        charStart,
        charEnd: charStart + text.length,
        confidence: mean(confs),
      });
    });

    const lineConfs = cells.filter((c) => c.mask !== 0 && c.confidence !== null).map((c) => c.confidence!);
    lines.push({
      lineIndex: li,
      braille: masks.map(maskToChar).join(""),
      text: lineText,
      box: r.box,
      confidence: mean(lineConfs),
      cells,
      words,
    });
    charOffset += lineText.length + 1; // +1 pel salt de línia
  });

  return { lines, text: lines.map((l) => l.text).join("\n"), confidence: mean(allConf) };
}

export function allWords(lines: RecognizedLine[]): RecognizedWord[] {
  return lines.flatMap((l) => l.words);
}
