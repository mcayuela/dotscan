#!/usr/bin/env bash
# Descarrega els pesos YOLOv8 de DotNeuralNet (MIT) a weights/yolov8_braille.pt
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p weights
URL="https://raw.githubusercontent.com/snoop2head/DotNeuralNet/main/weights/yolov8_braille.pt"
SHA="aeb1fe31f75dd9e3860434d4067c7537b1159a407ebc2848156aad8cda4ed842"
curl -fL "$URL" -o weights/yolov8_braille.pt
echo "$SHA  weights/yolov8_braille.pt" | sha256sum -c -
