import { scanBraille } from "../api";
import { textToBraille } from "../braille/translate";
import type { PreparedImage } from "../imageUtils";
import type { BoundingBoxPercent, BrailleGrade, Lang, ObrEngine, RecognizedLine, ScanSource } from "../types";
import { API_BASE, type EnginePreference } from "./config";
import { buildLines, type RawLine } from "./documentBuilder";
import { renderBraillePage } from "./sampleImage";

export type ScanStage = "prepare" | "detect" | "cells" | "translate";
export const SCAN_STAGES: ScanStage[] = ["prepare", "detect", "cells", "translate"];

export interface ScanRequest {
  image: PreparedImage;
  lang: Lang;
  grade: BrailleGrade;
  source: ScanSource;
  /** Geometria real coneguda (pàgines d'exemple generades): el resultat coincideix amb la imatge. */
  known?: RawLine[];
}

export interface ScanProgress {
  stage: ScanStage;
  /** 0–1 del procés complet. */
  progress: number;
}

export interface ScanOutput {
  engine: ObrEngine;
  lines: RecognizedLine[];
  text: string;
  confidence: number | null;
  durationMs: number;
  simulated: boolean;
}

export interface ScanOptions {
  signal?: AbortSignal;
  onProgress?: (p: ScanProgress) => void;
}

export interface ObrService {
  readonly engine: ObrEngine;
  scan(req: ScanRequest, opts?: ScanOptions): Promise<ScanOutput>;
}

// ───────────────────────────── utilitats ─────────────────────────────

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const id = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Avança la barra de progrés de manera fluida durant una etapa simulada. */
async function runStage(
  stage: ScanStage,
  ms: number,
  opts: ScanOptions,
): Promise<void> {
  const i = SCAN_STAGES.indexOf(stage);
  const steps = Math.max(3, Math.round(ms / 70));
  for (let s = 0; s <= steps; s++) {
    opts.onProgress?.({ stage, progress: (i + s / steps) / SCAN_STAGES.length });
    if (s < steps) await sleep(ms / steps, opts.signal);
  }
}

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

// ───────────────────────────── textos d'exemple ─────────────────────────────

/** Mostres realistes (cartells, receptes, avisos), ja tallades en línies curtes com al paper. */
export const SAMPLE_TEXTS: Record<Lang, string[][]> = {
  ca: [
    ["Benvinguts a DotScan.", "La lectura és un dret", "de totes les persones.", "Sala 3, planta 2."],
    ["Farmàcia de guàrdia:", "obert de 9 a 21 h.", "Preneu 2 comprimits", "cada 8 hores."],
    ["Sortida d'emergència.", "No bloquegeu el pas.", "Ascensor a la dreta."],
  ],
  es: [
    ["Bienvenidos a DotScan.", "La lectura es un derecho", "de todas las personas.", "Aula 3, planta 2."],
    ["Farmacia de guardia:", "abierto de 9 a 21 h.", "Tomar 2 comprimidos", "cada 8 horas."],
    ["Salida de emergencia.", "No bloqueen el paso.", "Ascensor a la derecha."],
  ],
  en: [
    ["Welcome to DotScan.", "Reading is a right", "for every person.", "Room 3, second floor."],
    ["Pharmacy hours:", "open from 9 to 21 h.", "Take 2 tablets", "every 8 hours."],
    ["Emergency exit.", "Do not block the way.", "Lift on the right."],
  ],
};

let sampleCounter = 0;
function pickSample(lang: Lang): string[] {
  const list = SAMPLE_TEXTS[lang];
  return list[sampleCounter++ % list.length];
}

function confidencesFor(braille: string, rnd: () => number, base: number): number[] {
  return Array.from(braille).map(() => {
    const low = rnd() < 0.05;
    const c = low ? 0.55 + rnd() * 0.25 : base + rnd() * (0.995 - base);
    return Math.round(c * 1000) / 1000;
  });
}

/** Genera una pàgina d'exemple: imatge sintètica + geometria exacta de cada cel·la. */
export async function createSamplePage(lang: Lang): Promise<{ image: PreparedImage; known: RawLine[] }> {
  const textLines = pickSample(lang);
  const braille = textLines.map((l) => textToBraille(l, lang));
  const page = await renderBraillePage(braille, sampleCounter);
  const rnd = seeded(Date.now());
  const known: RawLine[] = braille.map((b, i) => ({
    lineIndex: i,
    braille: b,
    box: page.lineBoxes[i],
    cellBoxes: page.cellBoxes[i],
    cellConfidences: confidencesFor(b, rnd, 0.9),
  }));
  return {
    image: { blob: page.blob, url: URL.createObjectURL(page.blob), width: page.width, height: page.height },
    known,
  };
}

/** Col·loca un text d'exemple centrat sobre una foto qualsevol (només per a la simulació). */
function layoutOverPhoto(braille: string[], image: PreparedImage, rnd: () => number): RawLine[] {
  const maxCells = Math.max(...braille.map((b) => Array.from(b).length), 1);
  const aspect = image.width / image.height;
  // Les cel·les Braille són ~1:1.6; ajustem perquè càpiguen dins del 84% central.
  const cellW = Math.min(84 / maxCells, ((70 / braille.length) * 0.62) / aspect / 1.15);
  const cellH = cellW * aspect * 1.55;
  const lineStep = cellH * 1.6;
  const blockH = lineStep * (braille.length - 1) + cellH;
  const top0 = (100 - blockH) / 2;
  const left0 = (100 - cellW * maxCells) / 2;
  return braille.map((b, i) => {
    const n = Array.from(b).length;
    const top = top0 + i * lineStep;
    const cellBoxes: BoundingBoxPercent[] = Array.from({ length: n }, (_, c) => ({
      top,
      height: cellH,
      left: left0 + c * cellW + cellW * 0.08,
      width: cellW * 0.84,
    }));
    return {
      lineIndex: i,
      braille: b,
      box: { top, left: left0, width: cellW * n, height: cellH },
      cellBoxes,
      cellConfidences: confidencesFor(b, rnd, 0.8),
    };
  });
}

// ───────────────────────────── motor simulat ─────────────────────────────

export const mockObrService: ObrService = {
  engine: "mock",
  async scan(req, opts = {}) {
    const t0 = performance.now();
    const rnd = seeded(Math.floor(t0 * 1000));
    const j = () => 0.8 + rnd() * 0.4; // variació de temps

    await runStage("prepare", 320 * j(), opts);
    await runStage("detect", 820 * j(), opts);
    const simulated = !req.known;
    const raw = req.known ?? layoutOverPhoto(pickSample(req.lang).map((l) => textToBraille(l, req.lang)), req.image, rnd);
    await runStage("cells", 420 * j(), opts);
    const built = buildLines(raw, req.lang);
    await runStage("translate", 320 * j(), opts);

    return { engine: "mock", ...built, durationMs: Math.round(performance.now() - t0), simulated };
  },
};

// ───────────────────────────── motor real (backend) ─────────────────────────────

export const apiObrService: ObrService = {
  engine: "api",
  async scan(req, opts = {}) {
    const t0 = performance.now();
    opts.onProgress?.({ stage: "prepare", progress: 0.05 });
    // El backend no informa del progrés: mostrem l'etapa de detecció mentre esperem.
    let fake = 0.25;
    opts.onProgress?.({ stage: "detect", progress: fake });
    const tick = setInterval(() => {
      fake = Math.min(0.7, fake + 0.02);
      opts.onProgress?.({ stage: "detect", progress: fake });
    }, 250);
    try {
      const result = await scanBraille(req.image.blob, req.lang, opts.signal);
      opts.onProgress?.({ stage: "cells", progress: 0.8 });
      const raw: RawLine[] = result.lines.map((l) => ({
        lineIndex: l.lineIndex,
        braille: l.brailleUnicode,
        box: l.boundingBoxPercent,
        text: l.text,
      }));
      const built = buildLines(raw, req.lang);
      opts.onProgress?.({ stage: "translate", progress: 1 });
      return { engine: "api", ...built, durationMs: Math.round(performance.now() - t0), simulated: false };
    } finally {
      clearInterval(tick);
    }
  },
};

// ───────────────────────────── selecció del motor ─────────────────────────────

let healthCache: { at: number; ok: boolean } | null = null;

/** Comprova si el backend i el servei OBR responen (GET /api/health). Resultat en memòria 30 s. */
export async function checkApiHealth(force = false): Promise<boolean> {
  if (!force && healthCache && Date.now() - healthCache.at < 30_000) return healthCache.ok;
  let ok = false;
  try {
    const res = await fetch(`${API_BASE}/api/health`, { signal: AbortSignal.timeout(2500) });
    const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    ok = res.ok && body?.ok === true;
  } catch {
    ok = false;
  }
  healthCache = { at: Date.now(), ok };
  return ok;
}

export async function resolveObrService(pref: EnginePreference): Promise<ObrService> {
  if (pref === "mock") return mockObrService;
  if (pref === "api") return apiObrService;
  return (await checkApiHealth()) ? apiObrService : mockObrService;
}
