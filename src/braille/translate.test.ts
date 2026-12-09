import { describe, expect, it } from "vitest";
import { brailleToDotsNotation, charToMask, dots, maskToChar } from "./cells";
import { textToBraille, translateBraille, translateLines, type Lang } from "./translate";

describe("cel·les", () => {
  it("calcula la màscara Unicode a partir dels punts", () => {
    expect(maskToChar(dots("1"))).toBe("⠁");
    expect(maskToChar(dots("125"))).toBe("⠓");
    expect(maskToChar(dots("3456"))).toBe("⠼");
    expect(maskToChar(dots("6"))).toBe("⠠");
    expect(maskToChar(dots("456"))).toBe("⠸");
    expect(maskToChar(dots("123456"))).toBe("⠿");
    expect(charToMask("⠓")).toBe(dots("125"));
    expect(charToMask("a")).toBeNull();
    expect(brailleToDotsNotation("⠓⠀⠁")).toBe("125 0 1");
  });
});

describe("alfabet i espais (comú)", () => {
  it.each<Lang>(["ca", "es", "en"])("a–z en %s", (lang) => {
    const braille = "⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵";
    expect(translateBraille(braille, lang)).toBe("abcdefghijklmnopqrstuvwxyz");
  });
  it("cel·la buida = espai", () => {
    expect(translateBraille("⠓⠕⠇⠁⠀⠍⠥⠝⠙⠕", "es")).toBe("hola mundo");
  });
  it("marca cel·les desconegudes", () => {
    expect(translateBraille("⠁⠿⠃", "en")).toBe("a▯b");
  });
  it("tradueix línies independents", () => {
    expect(translateLines(["⠁", "⠃"], "en")).toEqual(["a", "b"]);
  });
});

describe("majúscules", () => {
  it("majúscula simple amb ⠠ (punt 6)", () => {
    expect(translateBraille("⠠⠓⠕⠇⠁", "es")).toBe("Hola");
    expect(translateBraille("⠠⠓⠑⠇⠇⠕", "en")).toBe("Hello");
  });
  it("majúscula simple amb ⠨ (punts 4-6) en ca/es", () => {
    expect(translateBraille("⠨⠓⠕⠇⠁", "ca")).toBe("Hola");
  });
  it("paraula en majúscules (signe doble) acaba a l'espai", () => {
    expect(translateBraille("⠠⠠⠕⠝⠥⠀⠁⠃", "en")).toBe("ONU ab");
  });
  it("accents en majúscula", () => {
    expect(translateBraille("⠠⠷", "ca")).toBe("À");
    expect(translateBraille("⠠⠯", "ca")).toBe("Ç");
  });
});

describe("números", () => {
  it.each<Lang>(["ca", "es", "en"])("signe numèric + a–j en %s", (lang) => {
    expect(translateBraille("⠼⠁⠃⠉", lang)).toBe("123");
    expect(translateBraille("⠼⠁⠚⠚", lang)).toBe("100");
    expect(translateBraille("⠼⠊⠚⠀⠁", lang)).toBe("90 a");
  });
  it("el número acaba a l'espai i les lletres tornen a ser lletres", () => {
    expect(translateBraille("⠼⠁⠃⠀⠁⠃", "es")).toBe("12 ab");
  });
  it("signe de lletra talla el mode numèric", () => {
    expect(translateBraille("⠼⠁⠰⠁", "en")).toBe("1a");
  });
  it("decimals", () => {
    expect(translateBraille("⠼⠉⠂⠁⠙", "ca")).toBe("3,14");
    expect(translateBraille("⠼⠉⠲⠁⠙", "en")).toBe("3.14");
    expect(translateBraille("⠼⠁⠄⠚⠚⠚", "ca")).toBe("1.000");
  });
});

describe("català", () => {
  it("accents oberts i tancats", () => {
    expect(translateBraille("⠷⠮⠿⠌⠬⠪⠾", "ca")).toBe("àèéíòóú");
  });
  it("dièresi i ç", () => {
    expect(translateBraille("⠻⠳⠯", "ca")).toBe("ïüç");
  });
  it("ela geminada (l·l)", () => {
    expect(translateBraille("⠉⠑⠇⠐⠇⠥⠇⠁", "ca")).toBe("cel·lula");
  });
  it("apòstrof entre lletres i punt final", () => {
    expect(translateBraille("⠇⠄⠓⠕⠍⠑⠄", "ca")).toBe("l'home.");
    expect(translateBraille("⠙⠄⠁⠊⠛⠥⠁", "ca")).toBe("d'aigua");
    expect(translateBraille("⠁⠃⠄⠀⠁", "ca")).toBe("ab. a"); // ⠄ no precedeix lletra → punt
  });
  it("guionet i puntuació", () => {
    expect(translateBraille("⠙⠊⠛⠥⠑⠍⠤⠇⠕⠂⠀⠎⠊⠄", "ca")).toBe("diguem-lo, si.");
    expect(translateBraille("⠠⠍⠑⠎⠄⠀⠁⠇⠇⠁⠖", "ca")).toBe("Mes. alla!");
  });
  it("interrogació sense signe d'obertura", () => {
    expect(translateBraille("⠠⠟⠥⠊⠢", "ca")).toBe("Qui?");
  });
});

describe("targeta oficial «Alfabet Braille» d'ONCE (català)", () => {
  it("alfabet, accents, ç, w i l·l", () => {
    expect(translateBraille("⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚", "ca")).toBe("abcdefghij");
    expect(translateBraille("⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞", "ca")).toBe("klmnopqrst");
    expect(translateBraille("⠥⠧⠭⠽⠵", "ca")).toBe("uvxyz");
    expect(translateBraille("⠇⠐⠇⠀⠯⠀⠺", "ca")).toBe("l·l ç w");
    // à é è í ó ò ú ï ü
    expect(translateBraille("⠷⠿⠮⠌⠪⠬⠾⠻⠳", "ca")).toBe("àéèíóòúïü");
  });
  it("puntuació de la targeta: , ; : . ? ! “ ” ( ) - ' i signes de majúscula i número", () => {
    expect(translateBraille("⠂⠆⠒⠄⠢⠖", "ca")).toBe(",;:.?!");
    expect(translateBraille("⠦⠁⠴⠀⠣⠁⠜", "ca")).toBe("“a” (a)");
    expect(translateBraille("⠨⠁", "ca")).toBe("A"); // maj.
    expect(translateBraille("⠼⠁⠃", "ca")).toBe("12"); // núm.
    expect(translateBraille("⠁⠤⠃", "ca")).toBe("a-b"); // guió
    expect(translateBraille("⠙⠄⠁", "ca")).toBe("d'a"); // apòstrof
  });
});

describe("castellà", () => {
  it("ñ i accents", () => {
    expect(translateBraille("⠠⠝⠥⠻⠑⠵", "es")).toBe("Nuñez");
    expect(translateBraille("⠻", "es")).toBe("ñ");
    expect(translateBraille("⠷⠮⠌⠬⠾⠳", "es")).toBe("áéíóúü");
    expect(translateBraille("⠁⠻⠕", "es")).toBe("año");
  });
  it("signes d'obertura i tancament ¿? ¡!", () => {
    expect(translateBraille("⠢⠟⠥⠮⠀⠞⠁⠇⠢", "es")).toBe("¿qué tal?");
    expect(translateBraille("⠖⠠⠓⠕⠇⠁⠖", "es")).toBe("¡Hola!");
  });
  it("puntuació", () => {
    expect(translateBraille("⠁⠂⠀⠃⠆⠀⠉⠒⠀⠙⠄", "es")).toBe("a, b; c: d.");
    expect(translateBraille("⠣⠁⠜⠀⠦⠃⠴", "es")).toBe("(a) “b”");
  });
});

describe("anglès", () => {
  it("frase amb puntuació", () => {
    expect(translateBraille("⠠⠓⠑⠇⠇⠕⠂⠀⠺⠕⠗⠇⠙⠖", "en")).toBe("Hello, world!");
    expect(translateBraille("⠠⠊⠞⠄⠎⠀⠁⠀⠙⠁⠽⠲", "en")).toBe("It's a day.");
  });
  it("interrogació i cometes", () => {
    expect(translateBraille("⠓⠕⠺⠦", "en")).toBe("how?");
    expect(translateBraille("⠦⠓⠊⠴", "en")).toBe("“hi”");
  });
  it("parèntesis de dues cel·les", () => {
    expect(translateBraille("⠐⠣⠁⠐⠜", "en")).toBe("(a)");
  });
});

describe("ida i tornada (text → Braille → text)", () => {
  const samples: Record<Lang, string[]> = {
    ca: ["La cel·la és l'única", "Àngel, Ç i ï: això 12,5 m.", "ONU i Pau", "Quin dia! Què?"],
    es: ["¿Qué tal, señor Núñez?", "¡Hola! Pingüino", "Tengo 3 gatos y 10 perros.", "ONU y México"],
    en: ["Hello, World!", "It's 2025.", "NASA said \"hi\".", "How are you?"],
  };
  for (const lang of ["ca", "es", "en"] as Lang[]) {
    for (const s of samples[lang]) {
      it(`${lang}: ${s}`, () => {
        expect(translateBraille(textToBraille(s, lang), lang)).toBe(
          lang === "en" ? s.replace(/"hi"/, "“hi”") : s,
        );
      });
    }
  }
});
