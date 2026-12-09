import { describe, expect, it } from "vitest";
import { dots } from "../src/braille/cells.ts";
import { textToBraille, translateBraille } from "../src/braille/translate.ts";
import {
  bestWord,
  cellsToBraille,
  correctLine,
  makeLexicon,
  mirrorMask,
  type DetectedCell,
} from "./lexicon.ts";

const lex = makeLexicon([
  "de", "la", "que", "preparació", "silenciosa", "invisible", "abric", "hivern", "veiem",
  "síl·laba", "tònica", "bolígraf", "ciutats", "per", "protegir", "se",
]);

/** Cel·les "detectades" amb confiança alta a partir de text, per simular el detector. */
function detect(text: string, conf = 0.9): DetectedCell[] {
  const braille = textToBraille(text, "ca");
  const cells: DetectedCell[] = [];
  let gap = 0;
  for (const ch of braille) {
    const mask = ch.codePointAt(0)! - 0x2800;
    if (mask === 0) gap++;
    else {
      cells.push({ mask, conf, alts: [], spacesBefore: cells.length ? gap : 0 });
      gap = 0;
    }
  }
  return cells;
}

const text = (cells: Array<{ mask: number; spacesBefore: number }>) =>
  translateBraille(cellsToBraille(cells), "ca");

describe("mirrorMask", () => {
  it("és la imatge especular dreta↔esquerra", () => {
    expect(mirrorMask(dots("24"))).toBe(dots("15")); // i ↔ e
    expect(mirrorMask(dots("246"))).toBe(dots("135")); // ó ↔ o
    expect(mirrorMask(dots("346"))).toBe(dots("136")); // ò ↔ u
    expect(mirrorMask(dots("34"))).toBe(dots("16")); // í ↔ ⠡
    expect(mirrorMask(dots("14"))).toBe(dots("14")); // c és simètrica
  });
});

describe("correcció amb lèxic", () => {
  it("recupera els accents confosos amb la seva imatge especular", () => {
    // «preparaceo» en lloc de «preparació»: i→e i ó→o són imatges especulars
    const cells = detect("preparaceo");
    expect(text(correctLine(cells, "ca", lex).cells)).toBe("preparació");
    expect(text(correctLine(detect("tunica"), "ca", lex).cells)).toBe("tònica");
    // í (⠌) llegida com ⠡ (la seva imatge especular, que en català és el punt volat «·»)
    const boli = detect("bolígraf");
    boli[3] = { ...boli[3], mask: mirrorMask(boli[3].mask) };
    expect(text(correctLine(boli, "ca", lex).cells)).toBe("bolígraf");
  });

  it("usa les alternatives del detector abans que res", () => {
    const cells = detect("hilern");
    cells[2] = { ...cells[2], alts: [[dots("1236"), 0.3]] }; // el detector dubtava entre l i v
    expect(text(correctLine(cells, "ca", lex).cells)).toBe("hivern");
  });

  it("recupera un punt perdut (v → l)", () => {
    expect(text(correctLine(detect("hilern"), "ca", lex).cells)).toBe("hivern");
  });

  it("respecta les paraules vàlides i no inventa res amb noms propis", () => {
    expect(text(correctLine(detect("abric invisible"), "ca", lex).cells)).toBe("abric invisible");
    expect(text(correctLine(detect("xyzxyz"), "ca", lex).cells)).toBe("xyzxyz");
  });

  it("no toca els números ni la puntuació", () => {
    const l = correctLine(detect("abric, 123 que."), "ca", lex);
    expect(text(l.cells)).toBe("abric, 123 que.");
  });

  it("corregeix paraules dins d'una frase amb espais", () => {
    const l = correctLine(detect("la preparaceo silenciosa"), "ca", lex);
    expect(text(l.cells)).toBe("la preparació silenciosa");
  });

  it("detecta les línies llegides al revés (cara del darrere)", () => {
    const fwd = detect("la preparació silenciosa per que");
    const reversed = [...fwd].reverse().map((c, k) => ({
      ...c,
      spacesBefore: k === 0 ? 0 : fwd[fwd.length - k].spacesBefore,
    }));
    const l = correctLine(reversed, "ca", lex);
    expect(l.reversed).toBe(true);
    expect(text(l.cells)).toBe("la preparació silenciosa per que");
  });

  it("no inverteix una línia que ja és correcta", () => {
    const l = correctLine(detect("la preparació silenciosa"), "ca", lex);
    expect(l.reversed).toBe(false);
  });

  it("llegeix el signe de majúscula ⠨ (imatge especular: k) i el ⠼ confós amb v", () => {
    const cap = detect("kseparacio");
    expect(text(correctLine(cap, "ca", makeLexicon(["separació"])).cells)).toBe("Separació");
    // «veiem»: v llegida com ⠼, i e↔i (especulars)
    const v = detect("veiem");
    v[0] = { ...v[0], mask: mirrorMask(v[0].mask) };
    v[1] = { ...v[1], mask: mirrorMask(v[1].mask) };
    expect(text(correctLine(v, "ca", lex).cells)).toBe("veiem");
  });

  it("descarta cel·les duplicades (baaixes → baixes)", () => {
    expect(text(correctLine(detect("baaixes"), "ca", makeLexicon(["baixes"])).cells)).toBe("baixes");
  });

  it("bestWord retorna null si cap paraula del lèxic és prou propera", () => {
    expect(bestWord(detect("qqqqqq"), "ca", lex)).toBeNull();
  });
});
