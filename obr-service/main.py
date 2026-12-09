"""
Microservei OBR (Optical Braille Recognition) de DotScan.

Embolcalla Angelina Braille Reader (https://github.com/IlyaOvodov/AngelinaReader):
detecta cel·les Braille de 6 punts en fotografies reals i retorna, per línia, els
caràcters Unicode Braille i la caixa en % respecte la imatge. No tradueix res:
la traducció a ca/es/en es fa al backend de l'app.

    GET  /health   estat del servei i del model
    POST /detect   multipart amb el camp `image` → { imageWidth, imageHeight, lines: [...] }

Variables d'entorn:
    ANGELINA_DIR           carpeta del repo d'Angelina (per defecte ./AngelinaReader)
    ANGELINA_WEIGHTS       fitxer de pesos (per defecte $ANGELINA_DIR/weights/model.t7)
    OBR_DEVICE             'cpu' o 'cuda:0' (per defecte 'cpu')
    OBR_INFERENCE_WIDTH    amplada d'inferència (per defecte 1024)
    OBR_MAX_IMAGE_MB       mida màxima d'imatge (per defecte 15)
"""
import io
import logging
import os
import sys
import threading
import types
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image, ImageOps, UnidentifiedImageError

from lines import build_lines

log = logging.getLogger("obr")
logging.basicConfig(level=logging.INFO)

HERE = Path(__file__).resolve().parent
ANGELINA_DIR = Path(os.environ.get("ANGELINA_DIR", HERE / "AngelinaReader")).resolve()
WEIGHTS = Path(os.environ.get("ANGELINA_WEIGHTS", ANGELINA_DIR / "weights" / "model.t7"))
DEVICE = os.environ.get("OBR_DEVICE", "cpu")
INFERENCE_WIDTH = int(os.environ.get("OBR_INFERENCE_WIDTH", "1024"))
MAX_BYTES = int(float(os.environ.get("OBR_MAX_IMAGE_MB", "15")) * 1024 * 1024)

# Angelina només fa servir liblouis per a algunes llengües (EN2...). Nosaltres usem sempre
# l'etiqueta numèrica de cada cel·la i el mode 'RU' (taula pròpia, sense liblouis), així que
# si el mòdul `louis` no està instal·lat n'hi posem un de buit perquè la importació no falli.
try:
    import louis  # noqa: F401
except ImportError:
    sys.modules["louis"] = types.ModuleType("louis")


class Recognizer:
    """Carrega el model una sola vegada i serialitza les inferències (el model no és thread-safe)."""

    def __init__(self) -> None:
        self.engine = None
        self.error: Optional[str] = None
        self.lock = threading.Lock()

    def load(self) -> None:
        try:
            if not (ANGELINA_DIR / "model" / "infer_retinanet.py").exists():
                raise FileNotFoundError(
                    f"No trobo AngelinaReader a {ANGELINA_DIR}. Executa ./setup_angelina.sh "
                    "o defineix ANGELINA_DIR."
                )
            if not WEIGHTS.exists():
                raise FileNotFoundError(f"Falta el fitxer de pesos del model: {WEIGHTS}")

            sys.path.insert(0, str(ANGELINA_DIR))
            os.chdir(ANGELINA_DIR)  # Angelina fa servir rutes relatives (fonts, local_config)
            import model.infer_retinanet as infer  # type: ignore

            self.engine = infer.BrailleInference(
                params_fn=str(ANGELINA_DIR / "weights" / "param.txt"),
                model_weights_fn=str(WEIGHTS),
                create_script=None,
                inference_width=INFERENCE_WIDTH,
                device=DEVICE,
                verbose=1,
            )
            self.error = None
            log.info("Model Angelina carregat (%s, width=%d)", DEVICE, INFERENCE_WIDTH)
        except Exception as e:  # el servei arrenca igualment i ho explica a /health
            self.engine = None
            self.error = f"{type(e).__name__}: {e}"
            log.exception("No s'ha pogut carregar el model")

    def detect(self, img: Image.Image) -> dict:
        assert self.engine is not None
        with self.lock:
            # Sense detecció d'orientació ni alineació: així la imatge processada només
            # s'ha reescalat i els percentatges valen també per a la foto original.
            res = self.engine.run(
                img,
                lang="RU",  # només afecta el text d'Angelina, que ignorem; usem les etiquetes
                draw_refined=self.engine.DRAW_NONE,
                find_orientation=False,
                process_2_sides=False,
                align_results=False,
                repeat_on_aligned=False,
            )
        if res is None:
            raise ValueError("Angelina no ha pogut processar la imatge")
        proc = res["image"]
        return {
            "imageWidth": proc.width,
            "imageHeight": proc.height,
            "lines": build_lines(res["lines"], proc.width, proc.height),
        }


recognizer = Recognizer()


@asynccontextmanager
async def lifespan(_: FastAPI):
    await run_in_threadpool(recognizer.load)
    yield


app = FastAPI(title="DotScan OBR service", lifespan=lifespan)


@app.get("/health")
def health():
    if recognizer.engine is None:
        raise HTTPException(status_code=503, detail=f"Model no disponible: {recognizer.error}")
    return {"status": "ok", "model": WEIGHTS.name, "device": DEVICE}


@app.post("/detect")
async def detect(image: UploadFile = File(...)):
    if recognizer.engine is None:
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
