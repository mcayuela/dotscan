/**
 * Utilitats de cel·les Braille de 6 punts.
 *
 * Disposició de la cel·la (2x3):      Unicode:
 *   1 4                               U+2800 + màscara, on el punt n val 2^(n-1)
 *   2 5                               (punt 1 = bit 0 ... punt 6 = bit 5)
 *   3 6
 */

export const BRAILLE_BASE = 0x2800;

/** Màscara a partir d'una notació de punts, p. ex. dots("125") → ⠓. "" és la cel·la buida. */
export function dots(spec: string): number {
  let mask = 0;
  for (const c of spec) {
    const n = Number(c);
    if (!(n >= 1 && n <= 6)) throw new Error(`Punt Braille invàlid: ${c}`);
    mask |= 1 << (n - 1);
  }
  return mask;
}

export function maskToChar(mask: number): string {
  return String.fromCodePoint(BRAILLE_BASE + mask);
}

/** Retorna la màscara (0–255) si el caràcter és Unicode Braille, o null. */
export function charToMask(ch: string): number | null {
  const cp = ch.codePointAt(0);
  if (cp === undefined || cp < BRAILLE_BASE || cp > BRAILLE_BASE + 0xff) return null;
  return cp - BRAILLE_BASE;
}

/** Notació de punts d'una màscara: 0b000011 → "12"; cel·la buida → "0". */
export function maskToDots(mask: number): string {
  let s = "";
  for (let i = 0; i < 8; i++) if (mask & (1 << i)) s += String(i + 1);
  return s || "0";
}

export function brailleToDotsNotation(braille: string): string {
  return Array.from(braille)
    .map((c) => {
      const m = charToMask(c);
      return m === null ? c : maskToDots(m);
    })
    .join(" ");
}
