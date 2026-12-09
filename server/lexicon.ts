/**
 * Correcció amb lèxic de la lectura òptica.
 *
 * El detector comet errors típics: confon una cel·la amb la seva imatge especular (la cara
 * del darrere vista a través del paper: e↔i, o↔ó, ...), perd o inventa un punt, o llegeix
 * una línia del darrere (invertida). Aquí, per a cada paraula, busquem la paraula REAL del
 * lèxic (català / castellà / anglès) més probable segons les alternatives que ha donat el
 * detector, i triem el sentit de lectura de la línia que dóna més paraules vàlides.
 *
 * Només es corregeixen paraules que no són al lèxic: una paraula vàlida es respecta sempre.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { brailleInfo, type Lang } from "../src/braille/translate.ts";

export interface DetectedCell {
  mask: number;
  conf: number;
  alts: Array<[number, number]>;
  spacesBefore: number;
}

export interface Lexicon {
  has(word: string): boolean;
  /** Posició per freqüència (0 = la més freqüent). */
  rank(word: string): number | undefined;
  hasPrefix(prefix: string): boolean;
  size: number;
}

export function makeLexicon(words: string[]): Lexicon {
  const rank = new Map<string, number>();
  words.forEach((w, i) => {
    if (!rank.has(w)) rank.set(w, i);
  });
  const sorted = [...rank.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    size: sorted.length,
    has: (w) => rank.has(w),
    rank: (w) => rank.get(w),
    hasPrefix(prefix) {
      let lo = 0;
      let hi = sorted.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid] < prefix) lo = mid + 1;
        else hi = mid;
      }
      return lo < sorted.length && sorted[lo].startsWith(prefix);
    },
  };
}

const cache = new Map<Lang, Lexicon>();
export function loadLexicon(lang: Lang): Lexicon {
  let lex = cache.get(lang);
  if (!lex) {
    const file = fileURLToPath(new URL(`./lexicon/${lang}.txt`, import.meta.url));
    lex = makeLexicon(readFileSync(file, "utf8").split("\n").filter(Boolean));
    cache.set(lang, lex);
  }
  return lex;
}

// --- Paràmetres (en unitats de -log probabilitat) ---
const MIRROR_FACTOR = 0.3; // probabilitat relativa de la imatge especular
const EDIT_PROB = 0.02; // probabilitat d'un punt perdut/afegit que el detector no ha donat com a alternativa
const MAX_COST = 6.5;
const DROP_PROB = 0.04; // cel·la duplicada o de soroll
const MAX_EDITS = 3;
const BEAM = 300;
const FREQ_WEIGHT = 0.12;

const MIRROR_BITS: Array<[number, number]> = [
  [0, 3], [1, 4], [2, 5], // punt 1↔4, 2↔5, 3↔6
];

export function mirrorMask(mask: number): number {
  let m = 0;
  for (let i = 0; i < 6; i++) {
    if (mask & (1 << i)) {
      const pair = MIRROR_BITS.find(([a, b]) => a === i || b === i)!;
      m |= 1 << (pair[0] === i ? pair[1] : pair[0]);
    }
  }
  return m;
}

interface Hyp {
  mask: number;
  letter: string;
  logp: number;
  kind: "best" | "alt" | "mirror" | "edit";
}

function letterOf(lang: Lang, mask: number): string | undefined {
  const info = brailleInfo(lang);
  return info.letterByMask.get(mask) ?? (lang === "ca" && mask === 16 ? "·" : undefined);
}

function hypotheses(cell: DetectedCell, lang: Lang): Hyp[] {
  const out = new Map<number, Hyp>();
  const add = (mask: number, p: number, kind: Hyp["kind"]) => {
    const letter = letterOf(lang, mask);
    if (!letter) return;
    const prev = out.get(mask);
    const logp = Math.log(Math.max(p, 1e-4));
    if (!prev || logp > prev.logp) out.set(mask, { mask, letter, logp, kind });
  };
  add(cell.mask, cell.conf, "best");
  for (const [m, p] of cell.alts) add(m, p, "alt");
  add(mirrorMask(cell.mask), cell.conf * MIRROR_FACTOR, "mirror");
  for (let i = 0; i < 6; i++) add(cell.mask ^ (1 << i), EDIT_PROB, "edit");
  return [...out.values()];
}

/**
 * Millor paraula del lèxic per a una seqüència de cel·les, o null si no n'hi ha cap de raonable.
 * Retorna una màscara per cel·la, o null per a les cel·les que cal descartar (duplicats/soroll).
 */
export function bestWord(cells: DetectedCell[], lang: Lang, lex: Lexicon): Array<number | null> | null {
  const hyps = cells.map((c) => hypotheses(c, lang));
  const rawCost = cells.reduce((s, c) => s + Math.log(Math.max(c.conf, 1e-4)), 0);

  interface State {
    word: string;
    masks: Array<number | null>;
    logp: number;
    edits: number;
  }
  let beam: State[] = [{ word: "", masks: [], logp: 0, edits: 0 }];
  for (let ci = 0; ci < hyps.length; ci++) {
    const next: State[] = [];
    for (const st of beam) {
      // La cel·la pot ser un duplicat o soroll: la descartem (mai l'única de la paraula).
      if (cells.length > 2 && st.edits < MAX_EDITS) {
        next.push({
          word: st.word,
          masks: [...st.masks, null],
          logp: st.logp + Math.log(DROP_PROB),
          edits: st.edits + 1,
        });
      }
      for (const h of hyps[ci]) {
        const edits = st.edits + (h.kind === "best" || h.kind === "alt" ? 0 : 1);
        if (edits > MAX_EDITS) continue;
        const word = st.word + h.letter;
        if (!lex.hasPrefix(word)) continue;
        next.push({ word, masks: [...st.masks, h.mask], logp: st.logp + h.logp, edits });
      }
    }
    next.sort((a, b) => b.logp - a.logp);
    beam = next.slice(0, BEAM);
    if (beam.length === 0) return null;
  }

  let best: { masks: Array<number | null>; score: number } | null = null;
  for (const st of beam) {
    const r = lex.rank(st.word);
    if (r === undefined) continue;
    if (rawCost - st.logp > MAX_COST) continue;
    const score = st.logp - FREQ_WEIGHT * Math.log(r + 30);
    if (!best || score > best.score) best = { masks: st.masks, score };
  }
  return best?.masks ?? null;
}

// --- Paraules, línies ---

interface Word {
  gapBefore: number;
  cells: DetectedCell[];
}

function splitWords(cells: DetectedCell[]): Word[] {
  const words: Word[] = [];
  for (const c of cells) {
    if (c.spacesBefore > 0 || words.length === 0) words.push({ gapBefore: c.spacesBefore, cells: [c] });
    else words[words.length - 1].cells.push(c);
  }
  return words;
}

/** Digits (a–j) després del signe numèric: la paraula és realment un número. */
function isNumber(word: DetectedCell[], lang: Lang): boolean {
  const info = brailleInfo(lang);
  if (word[0].mask !== info.numberSign || word.length < 2) return false;
  const digit = (m: number) => "abcdefghij".includes(info.letterByMask.get(m) ?? "-");
  const seps = new Set([2, 4, 36]); // ⠂ (,)  ⠄ (.)  ⠤ (-)
  return word.slice(1).every((c) => digit(c.mask) || seps.has(c.mask));
}

/**
 * Corregeix una paraula (cel·les en ordre de lectura). Retorna una màscara per cel·la
 * (null = descartar) i quantes lletres formen paraula vàlida.
 */
function correctWord(
  word: DetectedCell[],
  lang: Lang,
  lex: Lexicon,
): { masks: Array<number | null>; valid: number } {
  const info = brailleInfo(lang);
  const masks: Array<number | null> = word.map((c) => c.mask);
  if (isNumber(word, lang)) return { masks, valid: 0 };

  // Signe de majúscula: el detector sovint el llegeix com la seva imatge especular (⠨ → k).
  const capital = [...info.capitalMasks][0];
  let start = 0;
  if (
    word.length >= 3 &&
    !info.capitalMasks.has(word[0].mask) &&
    word[0].mask === mirrorMask(capital) &&
    capital !== undefined
  ) {
    const rest = word.slice(1);
    const raw = rest.map((c) => letterOf(lang, c.mask) ?? "?").join("");
    const fixedRest = lex.has(raw) ? rest.map((c) => c.mask) : bestWord(rest, lang, lex);
    const asIs = word.map((c) => letterOf(lang, c.mask) ?? "?").join("");
    if (fixedRest && !lex.has(asIs)) {
      masks[0] = capital;
      fixedRest.forEach((m, k) => (masks[1 + k] = m));
      return { masks, valid: fixedRest.filter((m) => m !== null).length };
    }
  }

  // Cel·la "de paraula": una lletra, o una cel·la desconeguda (p. ex. la imatge especular
  // d'una lletra amb accent). No ho són els signes de puntuació ni de majúscula.
  const wordy = (c: DetectedCell) =>
    !info.capitalMasks.has(c.mask) &&
    (letterOf(lang, c.mask) !== undefined || !info.punctMasks.has(c.mask));

  let lettersValid = 0;
  let i = start;
  while (i < word.length) {
    if (!wordy(word[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < word.length && wordy(word[j])) j++;
    const seg = word.slice(i, j);
    const raw = seg.map((c) => letterOf(lang, c.mask) ?? "?").join("");
    if (lex.has(raw)) {
      lettersValid += seg.length;
    } else {
      const fixed = bestWord(seg, lang, lex);
      if (fixed) {
        fixed.forEach((m, k) => (masks[i + k] = m));
        lettersValid += fixed.filter((m) => m !== null).length;
      }
    }
    i = j;
  }
  return { masks, valid: lettersValid };
}

export interface CorrectedLine {
  /** Cel·les corregides amb els seus espais (ordre de lectura final). */
  cells: Array<{ mask: number; spacesBefore: number }>;
  reversed: boolean;
  /** Fracció de lletres que formen paraules del lèxic (0–1). */
  coverage: number;
}

function reverseCells(cells: DetectedCell[]): DetectedCell[] {
  const n = cells.length;
  return cells.map((_, k) => {
    const src = cells[n - 1 - k];
    return { ...src, spacesBefore: k === 0 ? 0 : cells[n - k].spacesBefore };
  });
}

function run(cells: DetectedCell[], lang: Lang, lex: Lexicon): CorrectedLine {
  const out: Array<{ mask: number; spacesBefore: number }> = [];
  let valid = 0;
  const letters = cells.length;
  for (const w of splitWords(cells)) {
    const r = correctWord(w.cells, lang, lex);
    let gap = w.gapBefore;
    w.cells.forEach((_, k) => {
      const m = r.masks[k];
      if (m === null) return;
      out.push({ mask: m, spacesBefore: gap });
      gap = 0;
    });
    valid += r.valid;
  }
  return { cells: out, reversed: false, coverage: letters ? Math.min(valid / letters, 1) : 0 };
}

/**
 * Corregeix una línia amb el lèxic i, si la lectura invertida (cara del darrere) dóna
 * clarament més paraules vàlides, retorna aquesta.
 */
export function correctLine(cells: DetectedCell[], lang: Lang, lex: Lexicon): CorrectedLine {
  if (cells.length === 0) return { cells: [], reversed: false, coverage: 0 };
  const fwd = run(cells, lang, lex);
  if (cells.length < 4) return fwd;
  const rev = run(reverseCells(cells), lang, lex);
  // Només invertim si el sentit normal quasi no forma paraules i l'invertit en forma moltes.
  if (fwd.coverage < 0.6 && rev.coverage >= fwd.coverage + 0.3 && rev.coverage >= 0.7) {
    return { ...rev, reversed: true };
  }
  return fwd;
}

export function cellsToBraille(cells: Array<{ mask: number; spacesBefore: number }>): string {
  return cells
    .map((c) => String.fromCodePoint(0x2800).repeat(c.spacesBefore) + String.fromCodePoint(0x2800 + c.mask))
    .join("");
}
