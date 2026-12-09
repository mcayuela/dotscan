"""
Generador de pàgines de braille sintètiques (cara i interpoint) en format YOLO.

Per què: el model original només va veure pàgines d'una cara. En una pàgina per les dues cares,
els punts del darrere es veuen com a petites enfonsades amb l'ombra invertida i el detector les
llegeix com a punts reals. Aquí generem pàgines amb:
  - punts en relleu (cara) amb llum i ombra segons una direcció de llum aleatòria,
  - punts del darrere (verso) intercalats, ombrejats al revés i més suaus, SENSE etiqueta,
    perquè el model aprengui a ignorar-los,
  - perspectiva, rotació, gradients de llum, soroll, desenfocament i JPEG.

Etiquetes: una caixa per cel·la amb punts (la cel·la sencera, com al model original: ~0,7 x 1,1
del pas de cel·la), classe = nom de 6 bits igual que els pesos originals (vegeu names.txt).

Ús:  python train/synth.py --out data/synth --n 6000 --seed 1
"""
from __future__ import annotations

import argparse
import json
import math
import random
from pathlib import Path

import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lines import mask_from_class_name  # noqa: E402

HERE = Path(__file__).parent
# Posició (columna, fila) de cada punt 1..6 dins la cel·la: 1,2,3 a l'esquerra; 4,5,6 a la dreta.
DOT_POS = {1: (0, 0), 2: (0, 1), 3: (0, 2), 4: (1, 0), 5: (1, 1), 6: (1, 2)}


def class_names() -> list[str]:
    """Els 64 noms de classe (cadenes de 6 bits) en l'ordre del model original."""
    return [format(i, "06b") for i in range(64)]  # '000000'..'111111', com els pesos


def mask_from_name(name: str) -> int:
    return mask_from_class_name(name)  # mateixa convenció que el servei


def build_class_index() -> dict[int, int]:
    return {mask_from_name(n): i for i, n in enumerate(class_names())}


def corpus_lines(corpus: dict, rng: random.Random) -> list[str]:
    lang = rng.choice(list(corpus))
    return corpus[lang]


def wrap(sentences: list[str], cols: int, rows: int, rng: random.Random) -> list[str]:
    """Reparteix frases en línies de com a màxim `cols` cel·les, tallant per paraules."""
    lines: list[str] = []
    para = 0
    while len(lines) < rows:
        s = rng.choice(sentences)
        words = s.split("⠀")
        cur = ""
        for w in words:
            if len(w) > cols:
                continue
            if cur and len(cur) + 1 + len(w) > cols:
                lines.append(cur)
                cur = w
            else:
                cur = (cur + "⠀" + w) if cur else w
            if len(lines) >= rows:
                break
        if cur and len(lines) < rows:
            lines.append(cur)
        para += 1
        if rng.random() < 0.25 and len(lines) < rows:
            lines.append("")  # línia en blanc entre paràgrafs
        if rng.random() < 0.3 and lines and lines[-1]:
            lines[-1] = lines[-1]  # (res: manté l'última línia curta)
    return lines[:rows]


def bump(h: np.ndarray, cx: float, cy: float, sigma: float, amp: float) -> None:
    r = int(sigma * 3.5) + 1
    x0, x1 = max(int(cx) - r, 0), min(int(cx) + r + 1, h.shape[1])
    y0, y1 = max(int(cy) - r, 0), min(int(cy) + r + 1, h.shape[0])
    if x0 >= x1 or y0 >= y1:
        return
    xs = np.arange(x0, x1)[None, :] - cx
    ys = np.arange(y0, y1)[:, None] - cy
    h[y0:y1, x0:x1] += amp * np.exp(-(xs * xs + ys * ys) / (2 * sigma * sigma))


def render_page(sentences, rng: random.Random, W: int, H: int, p: float, interpoint: bool):
    """Retorna (heightmap, paper_mask, etiquetes[(mask,cx,cy,w,h)] en píxels de la pàgina)."""
    d = p / 2.4  # separació entre punts
    line_pitch = p * rng.uniform(1.65, 1.95)
    sigma = d * rng.uniform(0.17, 0.24)
    margin_x = rng.uniform(1.5, 4.0) * p
    margin_y = rng.uniform(1.0, 3.0) * p
    cols = int((W - 2 * margin_x) // p)
    rows = int((H - 2 * margin_y) // line_pitch)
    margin_x = (W - cols * p) / 2  # marges simètriques: el verso (girat) cau sobre la mateixa zona
    hmap = np.zeros((H, W), np.float32)
    labels = []
    amp = rng.uniform(0.8, 1.2)
    if rows < 1 or cols < 4:
        return hmap, labels
    n_rows = max(1, int(rows * rng.uniform(0.55, 1.0)))
    lines = wrap(sentences, cols, n_rows, rng)
    indent = rng.choice([0, 0, 0, 2, 3])
    for r, line in enumerate(lines):
        y0 = margin_y + r * line_pitch
        for c, ch in enumerate(line):
            m = ord(ch) - 0x2800
            if m <= 0:
                continue
            x0 = margin_x + (c + (indent if c == 0 and rng.random() < 0.1 else 0)) * p
            for dot in range(6):
                if m >> dot & 1:
                    col, row = DOT_POS[dot + 1]
                    bump(hmap, x0 + col * d, y0 + row * d, sigma, amp)
            bw, bh = d * rng.uniform(1.55, 1.8), 2 * d * rng.uniform(1.25, 1.4)
            labels.append((m, x0 + d / 2, y0 + d, bw, bh))
    if interpoint:
        # Cara de darrere: un altre text, llegit des de l'altra banda → mirall horitzontal i
        # desplaçat perquè els punts caiguin entre els de davant.
        back_sent = sentences
        vh = np.zeros_like(hmap)
        vlines = wrap(back_sent, cols, n_rows, rng)
        voff_y = line_pitch * rng.uniform(0.3, 0.5)
        voff_x = d * rng.uniform(0.35, 0.65)
        for r, line in enumerate(vlines):
            y0 = margin_y + r * line_pitch + voff_y
            for c, ch in enumerate(line):
                m = ord(ch) - 0x2800
                for dot in range(6):
                    if m > 0 and m >> dot & 1:
                        col, row = DOT_POS[dot + 1]
                        bump(vh, margin_x + c * p + col * d + voff_x, y0 + row * d, sigma, amp)
        vh = cv2.flip(vh, 1)  # el verso es veu girat
        hmap -= vh * rng.uniform(0.45, 0.95)  # enfonsat des de davant
    return hmap, labels


def shade(hmap: np.ndarray, rng: random.Random, sigma: float) -> np.ndarray:
    """Il·lumina el relleu amb una llum direccional + una mica d'ambient; retorna gris 0..1."""
    az = rng.uniform(0, 2 * math.pi)
    elev = rng.uniform(0.35, 1.2)
    lx, ly = math.cos(az) * elev, math.sin(az) * elev
    gy, gx = np.gradient(hmap)
    k = rng.uniform(0.9, 1.8) * sigma  # relleu → pendent
    lit = -(gx * lx + gy * ly) * k
    ao = -np.clip(cv2.GaussianBlur(hmap, (0, 0), sigma * 2.2) - hmap * 0.6, 0, None) * rng.uniform(0.02, 0.07)
    return lit * 1.0 + ao


def background(h: int, w: int, rng: random.Random) -> np.ndarray:
    base = np.array([rng.uniform(0.05, 0.6), rng.uniform(0.05, 0.5), rng.uniform(0.05, 0.45)], np.float32)
    bg = np.ones((h, w, 3), np.float32) * base
    noise = cv2.resize(np.random.default_rng(rng.randrange(2**31)).random((8, 8)).astype(np.float32), (w, h))
    return np.clip(bg * (0.6 + 0.8 * noise[..., None]), 0, 1)


def make_image(corpus, rng: random.Random, out_w: int, out_h: int, cls_index):
    W, H = 1500, 1900
    p = rng.uniform(46, 70)  # pas de cel·la a la pàgina en píxels (abans de reduir-la)
    interpoint = rng.random() < 0.6
    sentences = corpus_lines(corpus, rng)
    hmap, labels = render_page(sentences, rng, W, H, p, interpoint)
    sigma = p / 2.4 * 0.2
    shaded = shade(hmap, rng, sigma)

    paper = np.array([rng.uniform(0.78, 0.96)] * 3, np.float32) * np.array(
        [1.0, rng.uniform(0.96, 1.0), rng.uniform(0.9, 1.0)], np.float32
    )
    page = np.ones((H, W, 3), np.float32) * paper
    # llum no uniforme (degradat + vinyeta)
    gx = np.linspace(-1, 1, W, dtype=np.float32)[None, :]
    gy = np.linspace(-1, 1, H, dtype=np.float32)[:, None]
    ang = rng.uniform(0, 2 * math.pi)
    grad = 1 + rng.uniform(0.0, 0.35) * (gx * math.cos(ang) + gy * math.sin(ang))
    page *= grad[..., None]
    page += shaded[..., None] * rng.uniform(0.9, 1.6)
    page = np.clip(page, 0, 1)

    # Perspectiva: la pàgina se situa dins la imatge de sortida amb rotació/escala/inclinació.
    scale = (out_w / W) * rng.uniform(0.95, 1.35)
    cx, cy = out_w / 2 + rng.uniform(-0.05, 0.05) * out_w, out_h / 2 + rng.uniform(-0.05, 0.05) * out_h
    rot = math.radians(rng.uniform(-9, 9))
    tilt = rng.uniform(0, 0.12)
    src = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
    dst = []
    for (x, y) in src:
        u, v = (x - W / 2) * scale, (y - H / 2) * scale
        u, v = u * math.cos(rot) - v * math.sin(rot), u * math.sin(rot) + v * math.cos(rot)
        s = 1 - tilt * (v / (H * scale)) * rng.uniform(0.7, 1.3) * 0.5  # fuga vertical
        dst.append([cx + u * s, cy + v])
    dst = np.float32(dst)
    Hm = cv2.getPerspectiveTransform(src, dst)
    bg = background(out_h, out_w, rng)
    warped = cv2.warpPerspective(page, Hm, (out_w, out_h), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_CONSTANT)
    mask = cv2.warpPerspective(np.ones((H, W), np.float32), Hm, (out_w, out_h), flags=cv2.INTER_LINEAR)
    img = warped * mask[..., None] + bg * (1 - mask[..., None])

    # Efectes de càmera
    if rng.random() < 0.7:
        k = rng.uniform(0.3, 1.1)
        img = cv2.GaussianBlur(img, (0, 0), k)
    img = img * rng.uniform(0.75, 1.1) + np.random.default_rng(rng.randrange(2**31)).normal(
        0, rng.uniform(0.005, 0.03), img.shape
    ).astype(np.float32)
    img = np.clip(img, 0, 1)
    img8 = (img * 255).astype(np.uint8)

    # Etiquetes → píxels de sortida (caixa de la cel·la transformada)
    lines_out = []
    for m, lx, ly, bw, bh in labels:
        pts = np.float32([[lx - bw / 2, ly - bh / 2], [lx + bw / 2, ly - bh / 2],
                          [lx + bw / 2, ly + bh / 2], [lx - bw / 2, ly + bh / 2]]).reshape(-1, 1, 2)
        q = cv2.perspectiveTransform(pts, Hm).reshape(-1, 2)
        x1, y1 = q.min(0)
        x2, y2 = q.max(0)
        if x2 <= 0 or y2 <= 0 or x1 >= out_w or y1 >= out_h:
            continue
        x1, y1, x2, y2 = max(x1, 0), max(y1, 0), min(x2, out_w), min(y2, out_h)
        if (x2 - x1) < 4 or (y2 - y1) < 4:
            continue
        lines_out.append(
            f"{cls_index[m]} {(x1 + x2) / 2 / out_w:.6f} {(y1 + y2) / 2 / out_h:.6f} "
            f"{(x2 - x1) / out_w:.6f} {(y2 - y1) / out_h:.6f}"
        )
    return img8, lines_out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/synth")
    ap.add_argument("--n", type=int, default=6000)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--corpus", default=str(HERE / "corpus.json"))
    ap.add_argument("--val", type=float, default=0.08)
    ap.add_argument("--size", type=int, default=1024, help="costat llarg de la imatge de sortida")
    a = ap.parse_args()

    corpus = json.load(open(a.corpus, encoding="utf8"))
    cls_index = build_class_index()
    out = Path(a.out)
    for sp in ("train", "val"):
        (out / "images" / sp).mkdir(parents=True, exist_ok=True)
        (out / "labels" / sp).mkdir(parents=True, exist_ok=True)
    rng = random.Random(a.seed)
    long_side, short = a.size, int(a.size * 0.75)
    for i in range(a.n):
        sp = "val" if rng.random() < a.val else "train"
        landscape = rng.random() < 0.25
        w, h = (long_side, short) if landscape else (short, long_side)
        img, lab = make_image(corpus, rng, w, h, cls_index)
        name = f"s{a.seed}_{i:06d}"
        quality = rng.randint(60, 95)
        cv2.imwrite(str(out / "images" / sp / f"{name}.jpg"), cv2.cvtColor(img, cv2.COLOR_RGB2BGR),
                    [cv2.IMWRITE_JPEG_QUALITY, quality])
        (out / "labels" / sp / f"{name}.txt").write_text("\n".join(lab))
        if i % 200 == 0:
            print(i, "/", a.n, flush=True)
    names = class_names()
    (out / "data.yaml").write_text(
        f"path: {out.resolve()}\ntrain: images/train\nval: images/val\nnames:\n"
        + "".join(f"  {i}: '{n}'\n" for i, n in enumerate(names))
    )
    print("llest:", out)


if __name__ == "__main__":
    main()
