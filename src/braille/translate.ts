import { charToMask, dots, maskToChar } from "./cells.ts";
import {
  DIGIT_LETTERS,
  LETTER_SIGN,
  NUMBER_SIGN,
  TABLES,
  UNKNOWN_CELL,
  type Lang,
  type LangTable,
} from "./tables.ts";

export type { Lang } from "./tables.ts";
export { LANGS } from "./tables.ts";

/** Tots els índexs derivats d'una taula, calculats una sola vegada per llengua. */
interface Compiled {
  table: LangTable;
  letterByMask: Map<number, string>;
  maskByLetter: Map<string, number>;
  /** Seqüències d'una cel·la: màscara → caràcter. */
  singleByMask: Map<number, string>;
  /** Seqüències de diverses cel·les, de més llarga a més curta. */
  seqs: Array<{ cells: number[]; char: string }>;
  pairedByMask: Map<number, { open: string; close: string }>;
  cellsByChar: Map<string, number[]>;
  capitalMasks: Set<number>;
  numberSepByMask: Map<number, string>;
  numberSepByChar: Map<string, number>;
}

const cache = new Map<Lang, Compiled>();

function cellsOf(spec: string): number[] {
  return spec.split("/").map(dots);
}

function compile(lang: Lang): Compiled {
  const hit = cache.get(lang);
  if (hit) return hit;
  const table = TABLES[lang];
  const c: Compiled = {
    table,
    letterByMask: new Map(),
    maskByLetter: new Map(),
    singleByMask: new Map(),
    seqs: [],
    pairedByMask: new Map(),
    cellsByChar: new Map(),
    capitalMasks: new Set(table.capital.map(dots)),
    numberSepByMask: new Map(table.numberSeparators.map(([d, ch]) => [dots(d), ch])),
    numberSepByChar: new Map(table.numberSeparators.map(([d, ch]) => [ch, dots(d)])),
  };
  for (const [ch, spec] of table.letters) {
    const m = dots(spec);
    c.letterByMask.set(m, ch);
    c.maskByLetter.set(ch, m);
    c.cellsByChar.set(ch, [m]);
  }
  for (const [ch, spec] of table.punct) {
    const cells = cellsOf(spec);
    if (cells.length === 1) c.singleByMask.set(cells[0], ch);
    else c.seqs.push({ cells, char: ch });
    c.cellsByChar.set(ch, cells);
  }
  for (const [spec, open, close] of table.paired) {
    const m = dots(spec);
    c.pairedByMask.set(m, { open, close });
    c.cellsByChar.set(open, [m]);
    c.cellsByChar.set(close, [m]);
  }
  c.seqs.sort((a, b) => b.cells.length - a.cells.length);
  cache.set(lang, c);
  return c;
}

const BLANK = 0;

/** Informació de les taules d'una llengua per a mòduls que treballen a nivell de cel·la. */
export function brailleInfo(lang: Lang) {
  const c = compile(lang);
  return {
    letterByMask: c.letterByMask,
    maskByLetter: c.maskByLetter,
    capitalMasks: c.capitalMasks,
    /** Cel·les de puntuació d'una sola cel·la (inclou les de context: ¿ ? ¡ ! “ ”). */
    punctMasks: new Set<number>([...c.singleByMask.keys(), ...c.pairedByMask.keys()]),
    numberSign: dots(NUMBER_SIGN),
  };
}

function isLetterChar(ch: string | undefined): boolean {
  return !!ch && ch.toLowerCase() !== ch.toUpperCase();
}

/** Cert si el caràcter anterior ja escrit indica començament de paraula. */
function atWordStart(out: string): boolean {
  if (out === "") return true;
  const last = out[out.length - 1];
  return /\s/.test(last) || "(\"«“¿¡[".includes(last);
}

/**
 * Tradueix UNA línia de Braille Unicode (⠀–⣿) a text.
 * Cel·la buida (⠀) = espai. Les cel·les desconegudes es marquen amb ▯.
 */
export function translateBraille(braille: string, lang: Lang): string {
  const c = compile(lang);
  // Caràcters no Braille (p. ex. espais normals) es conserven tal qual.
  const items = Array.from(braille).map((ch) => ({ ch, mask: charToMask(ch) }));

  let out = "";
  let capNext = false;
  let capWord = false;
  let numberMode = false;

  const emitLetter = (ch: string) => {
    out += capNext || capWord ? ch.toUpperCase() : ch;
    capNext = false;
  };

  for (let i = 0; i < items.length; i++) {
    const { ch, mask } = items[i];

    if (mask === null) {
      // Text pla dins la línia: tractem espais com a separadors de paraula.
      out += ch;
      if (/\s/.test(ch)) {
        capNext = capWord = numberMode = false;
      }
      continue;
    }
    // Només 6 punts: ignorem els punts 7 i 8 (no existeixen en aquest sistema).
    const m = mask & 0x3f;

    if (m === BLANK) {
      out += " ";
      capNext = capWord = numberMode = false;
      continue;
    }

    if (c.capitalMasks.has(m)) {
      const next = items[i + 1];
      if (next && next.mask !== null && (next.mask & 0x3f) === m) {
        capWord = true;
        capNext = false;
        i++;
      } else {
        capNext = true;
      }
      continue;
    }

    if (m === dots(NUMBER_SIGN)) {
      numberMode = true;
      continue;
    }
    if (m === dots(LETTER_SIGN)) {
      numberMode = false;
      continue;
    }

    if (numberMode) {
      const letter = c.letterByMask.get(m);
      const idx = letter ? DIGIT_LETTERS.indexOf(letter) : -1;
      if (idx >= 0) {
        out += String((idx + 1) % 10);
        continue;
      }
      const sep = c.numberSepByMask.get(m);
      if (sep) {
        out += sep;
        continue;
      }
      numberMode = false; // qualsevol altra cosa talla el número
    }

    // Seqüències de diverses cel·les (p. ex. parèntesis en anglès).
    const seq = c.seqs.find(
      (s) =>
        s.cells.every((cell, k) => {
          const it = items[i + k];
          return it && it.mask !== null && (it.mask & 0x3f) === cell;
        }),
    );
    if (seq) {
      out += seq.char;
      i += seq.cells.length - 1;
      continue;
    }

    const letter = c.letterByMask.get(m);
    if (letter) {
      emitLetter(letter);
      continue;
    }

    const pair = c.pairedByMask.get(m);
    if (pair) {
      out += atWordStart(out) ? pair.open : pair.close;
      continue;
    }

    if (m === dots("3") && c.table.dot3 === "contextual") {
      const next = items[i + 1];
      const nextIsLetter =
        !!next && next.mask !== null && c.letterByMask.has(next.mask & 0x3f);
      out += isLetterChar(out[out.length - 1]) && nextIsLetter ? "'" : ".";
      continue;
    }

    const punct = c.singleByMask.get(m);
    if (punct) {
      out += punct;
      if (punct === "-") capWord = false;
      continue;
    }

    out += UNKNOWN_CELL;
  }
  return out;
}

/** Tradueix diverses línies (una per element). */
export function translateLines(lines: string[], lang: Lang): string[] {
  return lines.map((l) => translateBraille(l, lang));
}

/**
 * Operació inversa (text → Braille Unicode) amb les mateixes taules.
 * Serveix per validar el traductor amb proves de ida i tornada i per generar
 * exemples sense haver de fer fotos.
 */
export function textToBraille(text: string, lang: Lang): string {
  const c = compile(lang);
  const chars = Array.from(text);
  const capSign = dots(c.table.capital[0]);
  const out: number[] = [];
  let numberMode = false;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];

    if (/\s/.test(ch)) {
      out.push(BLANK);
      numberMode = false;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      if (!numberMode) {
        out.push(dots(NUMBER_SIGN));
        numberMode = true;
      }
      out.push(c.maskByLetter.get(DIGIT_LETTERS[(Number(ch) + 9) % 10])!);
      continue;
    }

    if (numberMode) {
      const sepMask = c.numberSepByChar.get(ch);
      if (sepMask !== undefined && /[0-9]/.test(chars[i + 1] ?? "")) {
        out.push(sepMask);
        continue;
      }
      numberMode = false;
      if (c.maskByLetter.has(ch.toLowerCase()) && DIGIT_LETTERS.includes(ch.toLowerCase())) {
        out.push(dots(LETTER_SIGN));
      }
    }

    if (isLetterChar(ch)) {
      const lower = ch.toLowerCase();
      const mask = c.maskByLetter.get(lower);
      if (mask === undefined) {
        out.push(BLANK);
        continue;
      }
      if (ch !== lower) {
        // Seqüència de majúscules: paraula sencera si és ≥2 i no continua amb minúscula.
        let end = i;
        while (end < chars.length && isLetterChar(chars[end]) && chars[end] !== chars[end].toLowerCase()) end++;
        const runLen = end - i;
        const nextIsLower = isLetterChar(chars[end]);
        if (runLen >= 2 && !nextIsLower) {
          out.push(capSign, capSign);
          for (let k = i; k < end; k++) out.push(c.maskByLetter.get(chars[k].toLowerCase()) ?? BLANK);
          i = end - 1;
          continue;
        }
        out.push(capSign);
      }
      out.push(mask);
      continue;
    }

    // Cometes rectes: obertura a començament de paraula, tancament la resta.
    if (ch === '"') {
      const prev = chars[i - 1];
      out.push(...(c.cellsByChar.get(!prev || /\s/.test(prev) ? "“" : "”") ?? []));
      continue;
    }

    const cells = c.cellsByChar.get(ch);
    if (cells) out.push(...cells);
    else out.push(BLANK);
  }
  return out.map(maskToChar).join("");
}
