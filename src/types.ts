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

// ───────────────────────── Model del frontend (lector) ─────────────────────────

export type BrailleGrade = 1 | 2;
export type ScanSource = "camera" | "upload" | "sample";
export type ObrEngine = "mock" | "api";

/** Una cel·la de 6 punts reconeguda, amb la seva posició sobre la imatge. */
export interface BrailleCell {
  /** Índex dins la línia. */
  index: number;
  /** Màscara de punts 0–63 (bit i = punt i+1). 0 = cel·la buida / espai. */
  mask: number;
  box: BoundingBoxPercent;
  /** Confiança 0–1, o null si el motor no la proporciona. */
  confidence: number | null;
  /** Índex global de paraula del document (null per als espais). */
  wordIndex: number | null;
}

export interface RecognizedWord {
  /** Índex global dins del document. */
  index: number;
  lineIndex: number;
  text: string;
  braille: string;
  /** Posició del primer caràcter dins de `ScanDocument.text`. */
  charStart: number;
  charEnd: number;
  confidence: number | null;
}

export interface RecognizedLine {
  lineIndex: number;
  braille: string;
  text: string;
  box: BoundingBoxPercent;
  confidence: number | null;
  cells: BrailleCell[];
  words: RecognizedWord[];
}

export interface ScanDocument {
  id: string;
  createdAt: number;
  title: string;
  lang: Lang;
  grade: BrailleGrade;
  source: ScanSource;
  engine: ObrEngine;
  /** Imatge reduïda (data URL JPEG) per a l'estudi de lectura. Pot faltar si no hi cabia. */
  image: string | null;
  thumbnail: string | null;
  imageWidth: number;
  imageHeight: number;
  lines: RecognizedLine[];
  /** Text complet: línies separades per "\n". */
  text: string;
  confidence: number | null;
  durationMs: number;
  /** El text és d'exemple (simulació sobre una foto real): no correspon a la imatge. */
  simulated: boolean;
}
