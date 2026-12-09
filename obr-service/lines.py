"""Agrupa les cel·les Braille detectades (una caixa + una classe per cel·la) en línies de text.

Mòdul pur (sense torch ni FastAPI) perquè es pugui provar sense el model.
"""
from dataclasses import dataclass
from statistics import median
from typing import Any, Dict, List, Sequence

BRAILLE_BASE = 0x2800


@dataclass
class Cell:
    mask: int  # 0..63, bit i = punt i+1 (igual que Unicode Braille)
    x1: float
    y1: float
    x2: float
    y2: float
    conf: float = 1.0
    # Altres classes plausibles per a la mateixa cel·la: [(màscara, confiança), ...]
    alts: Sequence = ()

    @property
    def cx(self) -> float:
        return (self.x1 + self.x2) / 2

    @property
    def cy(self) -> float:
        return (self.y1 + self.y2) / 2

    @property
    def h(self) -> float:
        return self.y2 - self.y1


def mask_from_class_name(name: str) -> int:
    """El model anomena les classes amb 6 bits, un per punt: "010000" = punt 2 = ⠂."""
    if len(name) != 6 or set(name) - {"0", "1"}:
        raise ValueError(f"Nom de classe Braille invàlid: {name!r}")
    return sum(1 << i for i, bit in enumerate(name) if bit == "1")


def group_hypotheses(
    detections: Sequence[Cell], min_conf: float, iou_thr: float = 0.5
) -> List[Cell]:
    """
    Agrupa deteccions superposades (la mateixa cel·la amb classes diferents) en una sola cel·la
    amb la classe més probable i la resta com a `alts`. Només crea cel·les noves a partir de
    deteccions amb confiança >= min_conf; les més febles només hi poden afegir alternatives.
    """
    groups: List[Cell] = []
    for d in sorted(detections, key=lambda c: -c.conf):
        for g in groups:
            if _iou(d, g) >= iou_thr:
                if d.mask != g.mask and all(m != d.mask for m, _ in g.alts):
                    g.alts = tuple(g.alts) + ((d.mask, round(d.conf, 4)),)
                break
        else:
            if d.conf >= min_conf:
                groups.append(Cell(d.mask, d.x1, d.y1, d.x2, d.y2, d.conf, ()))
    return groups


def _iou(a: Cell, b: Cell) -> float:
    iw = min(a.x2, b.x2) - max(a.x1, b.x1)
    ih = min(a.y2, b.y2) - max(a.y1, b.y1)
    if iw <= 0 or ih <= 0:
        return 0.0
    inter = iw * ih
    union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter
    return inter / union


def _dedupe(cells: Sequence[Cell], iou_thr: float = 0.5) -> List[Cell]:
    """Elimina caixes duplicades (la mateixa cel·la detectada amb dues classes)."""
    kept: List[Cell] = []
    for c in sorted(cells, key=lambda c: -c.conf):
        if all(_iou(c, k) < iou_thr for k in kept):
            kept.append(c)
    return kept


def _percentile(values: Sequence[float], q: float) -> float:
    v = sorted(values)
    return v[min(len(v) - 1, int(q * len(v)))]


def _pct(v: float) -> float:
    return round(max(0.0, min(100.0, v)), 3)


def cells_to_lines(cells: Sequence[Cell], img_w: int, img_h: int) -> List[Dict[str, Any]]:
    """
    Retorna les línies en ordre de lectura amb el contracte de l'OBR:
    {lineIndex, brailleUnicode, boundingBoxPercent{top,left,width,height}}.

    - Línia: banda vertical d'una alçada de cel·la completa (el text ha d'estar dret).
    - Espais: l'espaiat habitual entre cel·les (mediana) és el pas; un salt ≥ 1,6 passos
      s'escriu com a cel·les buides (⠀), una per cada pas que falta.
    """
    if img_w <= 0 or img_h <= 0:
        raise ValueError("Mida d'imatge no vàlida")
    cells = _dedupe(cells)
    if not cells:
        return []

    # Les caixes del model s'ajusten als punts: una cel·la amb un sol punt és més petita que una de
    # completa. Per això mesurem la cel·la "completa" amb el percentil 90 de mides.
    W = _percentile([c.x2 - c.x1 for c in cells], 0.9)
    H = _percentile([c.h for c in cells], 0.9)

    # Línies: bandes verticals d'una alçada de cel·la. Una cel·la entra a la banda si el seu
    # centre cau dins [dalt, dalt + H]; una cel·la nova més avall obre una línia nova.
    rows: List[List[Cell]] = []
    tops: List[float] = []
    for c in sorted(cells, key=lambda c: c.y1):
        if rows and c.cy <= tops[-1] + H:
            rows[-1].append(c)
            tops[-1] = min(tops[-1], c.y1)
        else:
            rows.append([c])
            tops.append(c.y1)
    for row in rows:
        row.sort(key=lambda c: c.cx)

    # Pas horitzontal típic entre cel·les consecutives (només salts plausibles d'una cel·la).
    steps = [
        r[i + 1].cx - r[i].cx
        for r in rows
        for i in range(len(r) - 1)
        if 0.9 * W <= r[i + 1].cx - r[i].cx <= 3.0 * W
    ]
    pitch = median(steps) if steps else 2.2 * W

    rows.sort(key=lambda r: (min(c.y1 for c in r), min(c.x1 for c in r)))
    out = []
    for i, row in enumerate(rows):
        text = chr(BRAILLE_BASE + row[0].mask)
        for prev, cur in zip(row, row[1:]):
            dx = cur.cx - prev.cx
            if dx >= 1.6 * pitch:
                text += chr(BRAILLE_BASE) * min(max(1, round(dx / pitch) - 1), 8)
            text += chr(BRAILLE_BASE + cur.mask)
        left = _pct(min(c.x1 for c in row) / img_w * 100)
        top = _pct(min(c.y1 for c in row) / img_h * 100)
        right = _pct(max(c.x2 for c in row) / img_w * 100)
        bottom = _pct(max(c.y2 for c in row) / img_h * 100)
        cells_out = []
        for j, c in enumerate(row):
            gap = 0
            if j > 0:
                dx = c.cx - row[j - 1].cx
                if dx >= 1.6 * pitch:
                    gap = min(max(1, round(dx / pitch) - 1), 8)
            cells_out.append(
                {
                    "mask": c.mask,
                    "conf": round(c.conf, 4),
                    "alts": [[m, p] for m, p in c.alts][:4],
                    "spacesBefore": gap,
                }
            )
        out.append(
            {
                "lineIndex": i,
                "brailleUnicode": text,
                "cells": cells_out,
                "boundingBoxPercent": {
                    "top": top,
                    "left": left,
                    "width": round(max(right - left, 0.0), 3),
                    "height": round(max(bottom - top, 0.0), 3),
                },
            }
        )
    return out
