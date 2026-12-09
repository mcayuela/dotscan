/**
 * Genera un corpus de línies de braille (ca/es/en) per entrenar el detector amb pàgines
 * sintètiques. Fa servir el mateix traductor de l'app (textToBraille), així les cel·les són
 * les oficials de cada idioma. Ús: npx tsx scripts/make_corpus.ts [frases-per-idioma]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { textToBraille } from "../src/braille/translate.ts";
import type { Lang } from "../src/types.ts";

const N = Number(process.argv[2] ?? 4000);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

const out: Record<string, string[]> = {};
for (const lang of ["ca", "es", "en"] as Lang[]) {
  const words = readFileSync(new URL(`../server/lexicon/${lang}.txt`, import.meta.url), "utf8")
    .split("\n").filter(Boolean).slice(0, 30000);
  // Zipf aproximat: rang^-1 → mostregem l'índex amb distribució 1/x
  const word = () => words[Math.min(words.length - 1, Math.floor(Math.exp(rnd() * Math.log(words.length))) - 1)] ?? "a";
  const sentences: string[] = [];
  for (let i = 0; i < N; i++) {
    const n = 3 + Math.floor(rnd() * 9);
    const parts: string[] = [];
    for (let k = 0; k < n; k++) {
      let w = word();
      const r = rnd();
      if (r < 0.04) w = w[0].toUpperCase() + w.slice(1);
      else if (r < 0.06) w = w.toUpperCase();
      else if (r < 0.1) w = String(Math.floor(rnd() * 3000));
      if (rnd() < 0.08) w += pick([",", ".", ";", ":", "?", "!"]);
      if (rnd() < 0.03) w = "(" + w + ")";
      if (rnd() < 0.02) w = "“" + w + "”";
      parts.push(w);
    }
    let s = parts.join(" ");
    s = s[0].toUpperCase() + s.slice(1) + (rnd() < 0.7 ? "." : "");
    try {
      const b = textToBraille(s, lang);
      if (!b.includes("▯") && b.trim()) sentences.push(b);
    } catch { /* frase amb un caràcter no codificable: s'omet */ }
  }
  out[lang] = sentences;
}
writeFileSync(new URL("../obr-service/train/corpus.json", import.meta.url), JSON.stringify(out));
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
