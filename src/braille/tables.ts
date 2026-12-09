/**
 * Taules Braille de 6 punts per llengua. Tot el que depèn de la normativa viu aquí,
 * de manera que es pugui revisar/ajustar fàcilment contra el document oficial
 * (ONCE / CBE) sense tocar la lògica del traductor.
 *
 * Catalana: verificada contra la targeta oficial «Alfabet Braille» d'ONCE (grup social).
 * Castellana: mateix codi ONCE; accents/ñ estàndard, signes de puntuació com a la targeta.
 *
 * Notació: cada cel·la s'escriu com a llista de punts ("125" = punts 1,2,5 = ⠓).
 * Una seqüència de diverses cel·les s'escriu separada per "/" (p. ex. "5/126").
 */

export type Lang = "ca" | "es" | "en";
export const LANGS: Lang[] = ["ca", "es", "en"];

export interface LangTable {
  /** Lletres (en minúscula) → cel·la. */
  letters: Array<[string, string]>;
  /** Puntuació i símbols 1:1 (serveix per descodificar i codificar). */
  punct: Array<[string, string]>;
  /**
   * Cel·les que signifiquen coses diferents segons si són a començament de paraula
   * (obertura) o no (tancament): [cel·la, obertura, tancament].
   */
  paired: Array<[string, string, string]>;
  /** Signes de majúscula acceptats en lectura; el primer és el que s'usa en escriure. */
  capital: string[];
  /** Cel·la "3": apòstrof, punt, o segons el context (entre lletres = apòstrof). */
  dot3: "period" | "apostrophe" | "contextual";
  /** Separadors acceptats dins d'un número (després del signe numèric). */
  numberSeparators: Array<[string, string]>;
}

/** a–j */
const BASE: Array<[string, string]> = [
  ["a", "1"], ["b", "12"], ["c", "14"], ["d", "145"], ["e", "15"],
  ["f", "124"], ["g", "1245"], ["h", "125"], ["i", "24"], ["j", "245"],
  // k–t: a–j + punt 3
  ["k", "13"], ["l", "123"], ["m", "134"], ["n", "1345"], ["o", "135"],
  ["p", "1234"], ["q", "12345"], ["r", "1235"], ["s", "234"], ["t", "2345"],
  // u, v, x, y, z: a–e + punts 3 i 6; w és l'excepció internacional
  ["u", "136"], ["v", "1236"], ["x", "1346"], ["y", "13456"], ["z", "1356"],
  ["w", "2456"],
];

/** Signe numèric (⠼, punts 3-4-5-6): les cel·les a–j següents són 1–9, 0. */
export const NUMBER_SIGN = "3456";
/** Signe de lletra (⠰, punts 5-6): talla el mode numèric abans d'una lletra a–j. */
export const LETTER_SIGN = "56";
export const DIGIT_LETTERS = "abcdefghij"; // a=1 ... i=9, j=0

const ES: LangTable = {
  letters: [
    ...BASE,
    ["ñ", "12456"], ["á", "12356"], ["é", "2346"], ["í", "34"], ["ó", "346"],
    ["ú", "23456"], ["ü", "1256"],
  ],
  punct: [
    [",", "2"], [";", "23"], [":", "25"], [".", "3"],
    ["(", "126"], [")", "345"], ["“", "236"], ["”", "356"], ["-", "36"],
    ["*", "35"],
  ],
  paired: [["26", "¿", "?"], ["235", "¡", "!"]],
  capital: ["46", "6"],
  dot3: "period",
  numberSeparators: [["2", ","], ["3", "."]],
};

const CA: LangTable = {
  letters: [
    ...BASE,
    ["à", "12356"], ["è", "2346"], ["é", "123456"], ["í", "34"], ["ò", "346"],
    ["ó", "246"], ["ú", "23456"], ["ï", "12456"], ["ü", "1256"], ["ç", "12346"],
  ],
  punct: [
    [",", "2"], [";", "23"], [":", "25"], [".", "3"], ["'", "3"],
    ["?", "26"], ["!", "235"],
    ["(", "126"], [")", "345"], ["“", "236"], ["”", "356"], ["-", "36"],
    ["*", "35"],
    // punt volat (l·l, ela geminada): lletra + cel·la de punt 5 + lletra
    ["·", "5"],
  ],
  paired: [],
  capital: ["46", "6"],
  // El punt i l'apòstrof comparteixen cel·la (punt 3): apòstrof entre lletres, punt a la resta.
  dot3: "contextual",
  numberSeparators: [["2", ","], ["3", "."]],
};

const EN: LangTable = {
  letters: BASE,
  punct: [
    [",", "2"], [";", "23"], [":", "25"], [".", "256"], ["!", "235"],
    ["'", "3"], ["-", "36"], ["”", "356"],
    ["(", "5/126"], [")", "5/345"], ["*", "35/35"], ["/", "456/34"],
  ],
  paired: [["236", "“", "?"]],
  capital: ["6"],
  dot3: "apostrophe",
  numberSeparators: [["2", ","], ["256", "."]],
};

export const TABLES: Record<Lang, LangTable> = { ca: CA, es: ES, en: EN };

export const UNKNOWN_CELL = "▯";
