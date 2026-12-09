import { describe, expect, it } from "vitest";
import { textToBraille } from "../braille/translate";
import { buildLines } from "./documentBuilder";
import { toBrf } from "./exportService";

const box = { top: 10, left: 10, width: 80, height: 10 };

describe("buildLines", () => {
  it("enllaça cada cel·la amb la seva paraula i calcula les posicions del text", () => {
    const braille = textToBraille("Hola món", "ca");
    const { lines, text } = buildLines([{ lineIndex: 0, braille, box }], "ca");
    expect(text).toBe("Hola món");
    expect(lines[0].words.map((w) => w.text)).toEqual(["Hola", "món"]);
    const [w0, w1] = lines[0].words;
    expect(text.slice(w0.charStart, w0.charEnd)).toBe("Hola");
    expect(text.slice(w1.charStart, w1.charEnd)).toBe("món");
    const blank = lines[0].cells.find((c) => c.mask === 0)!;
    expect(blank.wordIndex).toBeNull();
    expect(lines[0].cells.filter((c) => c.wordIndex === 1).length).toBe(Array.from(textToBraille("món", "ca")).length);
  });

  it("numera les paraules de manera global entre línies i aprofita el text del backend", () => {
    const l1 = textToBraille("una dos", "es");
    const l2 = textToBraille("tres", "es");
    const { lines, text } = buildLines(
      [
        { lineIndex: 0, braille: l1, box, text: "uno dos" },
        { lineIndex: 1, braille: l2, box },
      ],
      "es",
    );
    expect(text).toBe("uno dos\ntres");
    expect(lines[1].words[0].index).toBe(2);
    expect(text.slice(lines[1].words[0].charStart, lines[1].words[0].charEnd)).toBe("tres");
  });

  it("calcula la confiança mitjana i reparteix les caixes si no n'hi ha", () => {
    const braille = textToBraille("ab", "en");
    const { lines, confidence } = buildLines([{ lineIndex: 0, braille, box, cellConfidences: [0.8, 1] }], "en");
    expect(confidence).toBeCloseTo(0.9);
    expect(lines[0].cells[1].box.left).toBeCloseTo(50);
  });
});

describe("toBrf", () => {
  it("converteix a North American Braille ASCII", () => {
    expect(toBrf([textToBraille("abc", "en")])).toBe("ABC\r\n");
  });
  it("talla a 40 cel·les per línia", () => {
    const long = textToBraille("word ".repeat(20).trim(), "en");
    const rows = toBrf([long]).split("\r\n").filter(Boolean);
    expect(rows.every((r) => r.length <= 40)).toBe(true);
    expect(rows.length).toBeGreaterThan(1);
  });
});

describe("textos d'exemple del motor simulat", () => {
  it("es llegeixen exactament igual després de passar-los a Braille", async () => {
    const { SAMPLE_TEXTS } = await import("./obrService");
    for (const lang of ["ca", "es", "en"] as const) {
      for (const sample of SAMPLE_TEXTS[lang]) {
        const raw = sample.map((l, i) => ({ lineIndex: i, braille: textToBraille(l, lang), box }));
        expect(buildLines(raw, lang).text).toBe(sample.join("\n"));
      }
    }
  });
});
