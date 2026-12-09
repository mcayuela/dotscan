import { charToMask } from "../braille/cells";
import type { BoundingBoxPercent } from "../types";

/** Geometria aproximada del Braille real (mm): punt 2,5 · cel·la 6 · línia 10. Escalada a píxels. */
const DOT = 22; // distància entre punts dins la cel·la
const CELL = DOT * 2.45; // pas entre cel·les
const LINE = DOT * 4.3; // pas entre línies
const RADIUS = DOT * 0.3;
const MARGIN = DOT * 3.2;
const PAD = DOT * 0.55; // marge de la caixa al voltant dels punts

export interface RenderedPage {
  blob: Blob;
  width: number;
  height: number;
  lineBoxes: BoundingBoxPercent[];
  cellBoxes: BoundingBoxPercent[][];
}

/**
 * Dibuixa una pàgina de paper amb punts en relleu a partir de línies Braille Unicode.
 * Les caixes retornades coincideixen exactament amb els punts dibuixats.
 */
export async function renderBraillePage(lines: string[], seed = 1): Promise<RenderedPage> {
  const maxCells = Math.max(...lines.map((l) => Array.from(l).length), 8);
  const width = Math.round(MARGIN * 2 + (maxCells - 1) * CELL + DOT);
  const height = Math.round(MARGIN * 2 + (lines.length - 1) * LINE + DOT * 2);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Paper càlid amb una mica de gra i un degradat de llum lateral.
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#fbf7ec");
  grad.addColorStop(1, "#ece4d0");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < (width * height) / 60; i++) {
    ctx.fillStyle = `rgba(120,100,60,${rnd() * 0.05})`;
    ctx.fillRect(rnd() * width, rnd() * height, 1.5, 1.5);
  }

  const pct = (x: number, y: number, w: number, h: number): BoundingBoxPercent => ({
    left: (x / width) * 100,
    top: (y / height) * 100,
    width: (w / width) * 100,
    height: (h / height) * 100,
  });

  const lineBoxes: BoundingBoxPercent[] = [];
  const cellBoxes: BoundingBoxPercent[][] = [];

  lines.forEach((line, li) => {
    const y0 = MARGIN + li * LINE;
    const chars = Array.from(line);
    const boxes: BoundingBoxPercent[] = [];
    chars.forEach((ch, ci) => {
      const x0 = MARGIN + ci * CELL;
      const mask = (charToMask(ch) ?? 0) & 0x3f;
      for (let d = 0; d < 6; d++) {
        if (!(mask & (1 << d))) continue;
        const cx = x0 + (d < 3 ? 0 : DOT) + (rnd() - 0.5) * 1.5;
        const cy = y0 + (d % 3) * DOT + (rnd() - 0.5) * 1.5;
        // Ombra a baix a la dreta i llum a dalt a l'esquerra: aspecte de relleu.
        ctx.beginPath();
        ctx.arc(cx + 2.2, cy + 2.6, RADIUS * 1.05, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(90,70,30,0.28)";
        ctx.fill();
        const g = ctx.createRadialGradient(cx - RADIUS * 0.4, cy - RADIUS * 0.4, 1, cx, cy, RADIUS);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, "#ddd3bb");
        ctx.beginPath();
        ctx.arc(cx, cy, RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
      }
      boxes.push(pct(x0 - PAD, y0 - PAD, DOT + PAD * 2, DOT * 2 + PAD * 2));
    });
    cellBoxes.push(boxes);
    const n = Math.max(chars.length, 1);
    lineBoxes.push(pct(MARGIN - PAD, y0 - PAD, (n - 1) * CELL + DOT + PAD * 2, DOT * 2 + PAD * 2));
  });

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", 0.9),
  );
  return { blob, width, height, lineBoxes, cellBoxes };
}
