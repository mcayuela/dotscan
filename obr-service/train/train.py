"""
Afina el detector amb pàgines sintètiques (cara + interpoint) i, si n'hi ha, fotos reals etiquetades.

Parteix dels pesos originals (DotNeuralNet) perquè ja coneix el braille; només s'adapta a pàgines
per les dues cares. IMPORTANT: no es poden girar imatges horitzontalment (fliplr=0): un mirall
canvia el significat de la cel·la.

Ús (a Colab, amb GPU):
    python train/synth.py --out data/synth --n 6000
    python train/train.py --data data/synth/data.yaml --epochs 40
Extra amb fotos teves ja etiquetades:  --data a.yaml (un sol YAML; copia-les dins data/synth/).
"""
import argparse
import shutil
from pathlib import Path

from ultralytics import YOLO

ap = argparse.ArgumentParser()
ap.add_argument("--data", default="data/synth/data.yaml")
ap.add_argument("--weights", default="weights/yolov8_braille.pt")
ap.add_argument("--epochs", type=int, default=40)
ap.add_argument("--imgsz", type=int, default=1024)
ap.add_argument("--batch", type=int, default=16)
ap.add_argument("--device", default=None)
ap.add_argument("--out", default="weights/yolov8_braille_interpoint.pt")
a = ap.parse_args()

model = YOLO(a.weights)
results = model.train(
    data=a.data, epochs=a.epochs, imgsz=a.imgsz, batch=a.batch, device=a.device,
    fliplr=0.0, flipud=0.0, degrees=0.0, mosaic=0.5, hsv_h=0.0, hsv_s=0.1, hsv_v=0.3,
    scale=0.35, translate=0.1, close_mosaic=5, patience=15, project="runs", name="interpoint",
    exist_ok=True,
)
best = Path(model.trainer.best)
Path(a.out).parent.mkdir(parents=True, exist_ok=True)
shutil.copy(best, a.out)
print("Pesos nous:", a.out)
