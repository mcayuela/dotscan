"""Conversió dels resultats d'Angelina Braille Reader al contracte de DotScan.

Mòdul pur (sense torch ni FastAPI) perquè es pugui provar sense el model.
"""
from typing import Any, Dict, Iterable, List

BRAILLE_BLANK = 0x2800


def _clamp_pct(v: float) -> float:
    return round(max(0.0, min(100.0, v)), 3)


def build_lines(lines: Iterable[Any], img_w: int, img_h: int) -> List[Dict[str, Any]]:
    """
    :param lines: objectes `Line` d'Angelina (`ln.chars`, cadascun amb `label` 0..63,
                  `spaces_before` i `refined_box` = [esq, dalt, dreta, baix] en píxels).
    :param img_w, img_h: mida de la imatge sobre la qual estan expressades les caixes.

    L'etiqueta (`label`) d'Angelina és una màscara de 6 bits on el bit i correspon al
    punt i+1: exactament la mateixa convenció que Unicode Braille (U+2800 + màscara).
    """
    if img_w <= 0 or img_h <= 0:
        raise ValueError("Mida d'imatge no vàlida")

    out = []
    for ln in lines:
        chars = list(ln.chars)
        if not chars:
            continue
        cells = []
        for ch in chars:
            label = int(ch.label)
            if not 0 <= label <= 63:
                raise ValueError(f"Etiqueta Braille fora de rang: {label}")
            cells.append(chr(BRAILLE_BLANK) * int(ch.spaces_before) + chr(BRAILLE_BLANK + label))

        boxes = [ch.refined_box for ch in chars]
        left = min(b[0] for b in boxes)
        top = min(b[1] for b in boxes)
        right = max(b[2] for b in boxes)
        bottom = max(b[3] for b in boxes)
        l, t = _clamp_pct(left / img_w * 100), _clamp_pct(top / img_h * 100)
        r, b = _clamp_pct(right / img_w * 100), _clamp_pct(bottom / img_h * 100)
        out.append(
            {
                "brailleUnicode": "".join(cells),
                "boundingBoxPercent": {
                    "top": t,
                    "left": l,
                    "width": round(max(r - l, 0.0), 3),
                    "height": round(max(b - t, 0.0), 3),
                },
            }
        )

    # Ordre de lectura: de dalt a baix (a igualtat, d'esquerra a dreta).
    out.sort(key=lambda x: (x["boundingBoxPercent"]["top"], x["boundingBoxPercent"]["left"]))
    for i, line in enumerate(out):
        line["lineIndex"] = i
    return [
        {"lineIndex": l["lineIndex"], "brailleUnicode": l["brailleUnicode"], "boundingBoxPercent": l["boundingBoxPercent"]}
        for l in out
    ]
