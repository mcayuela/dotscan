"""
Microservei OBR (Optical Braille Recognition) de DotScan.

Detecta cel·les Braille de 6 punts en fotografies amb una xarxa neuronal YOLOv8
(pesos de DotNeuralNet, entrenats amb els datasets Angelina, DSBI i imatges reals) i retorna,
per línia, els caràcters Unicode Braille i la caixa en % respecte la imatge.
No tradueix res: la traducció a ca/es/en es fa al backend de l'app.

    GET  /health   estat del servei i del model
    POST /detect   multipart amb el camp `image` → { imageWidth, imageHeight, lines: [...] }

Variables d'entorn:
    OBR_WEIGHTS      fitxer de pesos (per defecte ./weights/yolov8_braille.pt)
    OBR_CONF         confiança mínima (per defecte 0.15)
    OBR_IMGSZ        mida d'inferència (per defecte 640, la mida d entrenament)
    OBR_EXTRA_SCALES escales extra (per defecte 800,480); el backend tria la millor lectura per línia
    OBR_DEVICE       'cpu', '0' (GPU)... (per defecte automàtic)
    OBR_MAX_IMAGE_MB mida màxima d'imatge (per defecte 15)
"""
import io
import logging
import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image, ImageOps, UnidentifiedImageError

from lines import Cell, cells_to_lines, group_hypotheses, mask_from_class_name

log = logging.getLogger("obr")
logging.basicConfig(level=logging.INFO)

HERE = Path(__file__).resolve().parent
WEIGHTS = Path(os.environ.get("OBR_WEIGHTS", HERE / "weights" / "yolov8_braille.pt"))
CONF = float(os.environ.get("OBR_CONF", "0.15"))
ALT_CONF = float(os.environ.get("OBR_ALT_CONF", "0.05"))
IMGSZ = int(os.environ.get("OBR_IMGSZ", "640"))
# Escales extra: el model és força sensible a la mida d'inferència; llegir a diverses escales
# i deixar que el backend triï, línia per línia, la lectura que forma més paraules reals.
EXTRA_SCALES = [int(x) for x in os.environ.get("OBR_EXTRA_SCALES", "800,480").split(",") if x.strip()]
DEVICE = os.environ.get("OBR_DEVICE") or None
MAX_BYTES = int(float(os.environ.get("OBR_MAX_IMAGE_MB", "15")) * 1024 * 1024)


class Recognizer:
    """Carrega el model una vegada i serialitza les inferències."""

    def __init__(self) -> None:
        self.model = None
        self.error: Optional[str] = None
        self.lock = threading.Lock()

    def load(self) -> None:
        try:
            if not WEIGHTS.exists():
                raise FileNotFoundError(
                    f"Falta el fitxer de pesos: {WEIGHTS}. Executa download_weights (vegeu README)."
                )
            from ultralytics import YOLO

            model = YOLO(str(WEIGHTS))
            for name in model.names.values():  # valida que les 64 classes són màscares de 6 bits
                mask_from_class_name(str(name))
            self.model, self.error = model, None
            log.info("Model carregat: %s", WEIGHTS.name)
        except Exception as e:  # el servei arrenca igualment i ho explica a /health
            self.model, self.error = None, f"{type(e).__name__}: {e}"
            log.exception("No s'ha pogut carregar el model")

    def _lines_at(self, img: Image.Image, imgsz: int) -> list[dict]:
        with self.lock:
            # NMS per classe i confiança baixa: així per a cada cel·la tenim les alternatives
            # (p. ex. una cel·la i la seva imatge especular, o amb/sense accent).
            res = self.model.predict(
                img, conf=ALT_CONF, imgsz=imgsz, agnostic_nms=False, device=DEVICE, verbose=False
            )[0]
        names = self.model.names
        boxes = res.boxes
        detections = [
            Cell(mask_from_class_name(str(names[int(c)])), *map(float, xyxy), float(p))
            for xyxy, c, p in zip(boxes.xyxy.tolist(), boxes.cls.tolist(), boxes.conf.tolist())
        ]
        w, h = img.size
        return cells_to_lines(group_hypotheses(detections, CONF), w, h)

    def detect(self, img: Image.Image) -> dict:
        assert self.model is not None
        lines = self._lines_at(img, IMGSZ)
        extra = [self._lines_at(img, sz) for sz in EXTRA_SCALES if sz != IMGSZ]
        for line in lines:
            line["variants"] = [v for other in extra if (v := _match_line(line, other)) is not None]
        w, h = img.size
        return {"imageWidth": w, "imageHeight": h, "lines": lines}


def _match_line(line: dict, others: list[dict]) -> list[dict] | None:
    """Cel·les de la línia d'una altra escala que ocupa el mateix lloc (el solapament vertical
    i horitzontal més gran), o None."""
    a = line["boundingBoxPercent"]
    best, best_score = None, 0.0
    for o in others:
        b = o["boundingBoxPercent"]
        v = min(a["top"] + a["height"], b["top"] + b["height"]) - max(a["top"], b["top"])
        hz = min(a["left"] + a["width"], b["left"] + b["width"]) - max(a["left"], b["left"])
        if v <= 0 or hz <= 0:
            continue
        score = (v / max(min(a["height"], b["height"]), 1e-6)) * (hz / max(min(a["width"], b["width"]), 1e-6))
        if v / max(a["height"], 1e-6) > 0.5 and score > best_score and o.get("cells"):
            best, best_score = o["cells"], score
    return best


recognizer = Recognizer()


@asynccontextmanager
async def lifespan(_: FastAPI):
    await run_in_threadpool(recognizer.load)
    yield


app = FastAPI(title="DotScan OBR service", lifespan=lifespan)


@app.get("/health")
def health():
    if recognizer.model is None:
        raise HTTPException(status_code=503, detail=f"Model no disponible: {recognizer.error}")
    return {"status": "ok", "model": WEIGHTS.name}


@app.post("/detect")
async def detect(image: UploadFile = File(...)):
    if recognizer.model is None:
        raise HTTPException(status_code=503, detail=f"Model no disponible: {recognizer.error}")

    data = await image.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="La imatge és buida.")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail=f"La imatge supera {MAX_BYTES // (1024 * 1024)} MB.")

    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="El fitxer no és una imatge vàlida.")
    img = ImageOps.exif_transpose(img).convert("RGB")

    try:
        return await run_in_threadpool(recognizer.detect, img)
    except Exception as e:
        log.exception("Error detectant Braille")
        raise HTTPException(status_code=500, detail=f"Error processant la imatge: {e}")
