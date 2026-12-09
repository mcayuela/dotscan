import type { Lang } from "./braille/translate";

export type { Lang };

export interface BoundingBoxPercent {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Línia tal com la retorna el microservei OBR. */
export interface DetectedLine {
  lineIndex: number;
  brailleUnicode: string;
  boundingBoxPercent: BoundingBoxPercent;
}

/** Línia tal com la retorna /api/scan-braille (ja traduïda). */
export interface ScanLine extends DetectedLine {
  text: string;
}

export interface ScanResult {
  pageNumber: number | null;
  lines: ScanLine[];
}

export interface ApiError {
  error: string;
}
