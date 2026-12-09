import { charToMask } from "../braille/cells";
import type { ScanDocument } from "../types";

/**
 * North American Braille ASCII: el caràcter de la posició n correspon a la cel·la amb màscara n.
 * És el format habitual dels fitxers .BRF per a impressores i línies Braille.
 */
const BRAILLE_ASCII = " A1B'K2L@CIF/MSP\"E3H9O6R^DJG>NTQ,*5<-U8V.%[$+X!&;:4\\0Z7(_?W]#Y)=";
const BRF_COLS = 40;
const BRF_ROWS = 25;

export function toBrf(lines: string[]): string {
  const rows: string[] = [];
  for (const line of lines) {
    const ascii = Array.from(line)
      .map((ch) => BRAILLE_ASCII[(charToMask(ch) ?? 0) & 0x3f])
      .join("")
      .trimEnd();
    // Salt de línia per paraules a 40 cel·les.
    let rest = ascii;
    while (rest.length > BRF_COLS) {
      const cut = rest.lastIndexOf(" ", BRF_COLS) > 0 ? rest.lastIndexOf(" ", BRF_COLS) : BRF_COLS;
      rows.push(rest.slice(0, cut));
      rest = rest.slice(cut).trimStart();
    }
    rows.push(rest);
  }
  const pages: string[] = [];
  for (let i = 0; i < rows.length; i += BRF_ROWS) pages.push(rows.slice(i, i + BRF_ROWS).join("\r\n"));
  return pages.join("\r\n\f") + "\r\n";
}

function fileBase(doc: ScanDocument): string {
  const d = new Date(doc.createdAt);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  return `dotscan-${doc.lang}-${stamp}`;
}

export function downloadDocument(doc: ScanDocument, format: "txt" | "brf"): string {
  const name = `${fileBase(doc)}.${format}`;
  const content = format === "txt" ? doc.text + "\n" : toBrf(doc.lines.map((l) => l.braille));
  const blob = new Blob([content], { type: format === "txt" ? "text/plain;charset=utf-8" : "text/plain;charset=us-ascii" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}
