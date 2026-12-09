import type { Lang } from "./braille/translate";

export type { Lang };

export interface BoundingBoxPercent {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Cel·la detectada amb les alternatives que el model considera plausibles. */
export interface DetectedCellInfo {
  mask: number; // 0–63, bit i = punt i+1
  conf: number;
  alts: Array<[number, number]>; // [màscara, confiança]
  spacesBefore: number;
}

/** Línia tal com la retorna el microservei OBR. `cells` és opcional (extensió del contracte). */
export interface DetectedLine {
  lineIndex: number;
  brailleUnicode: string;
  boundingBoxPercent: BoundingBoxPercent;
  cells?: DetectedCellInfo[];
  /** Lectures alternatives de la mateixa línia fetes a altres escales. */
  variants?: DetectedCellInfo[][];
}

/** Línia tal com la retorna /api/scan-braille (ja traduïda). */
export interface ScanLine {
  lineIndex: number;
  text: string;
  brailleUnicode: string;
  boundingBoxPercent: BoundingBoxPercent;
}

export interface ScanResult {
  pageNumber: number | null;
  lines: ScanLine[];
}

export interface ApiError {
  error: string;
}
