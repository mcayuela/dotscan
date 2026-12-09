#!/usr/bin/env bash
# Descarrega Angelina Braille Reader (amb el submòdul pytorch_retinanet) i els pesos del model.
set -euo pipefail
cd "$(dirname "$0")"
DIR="${ANGELINA_DIR:-./AngelinaReader}"
WEIGHTS_URL="${ANGELINA_WEIGHTS_URL:-http://ovdv.ru/files/retina_chars_eced60.clr.008}"

if [ ! -d "$DIR/.git" ]; then
  git clone --recursive --depth 1 https://github.com/IlyaOvodov/AngelinaReader.git "$DIR"
fi
if [ ! -s "$DIR/weights/model.t7" ]; then
  echo "Descarregant pesos del model..."
  curl -fL "$WEIGHTS_URL" -o "$DIR/weights/model.t7"
fi
echo "Angelina llesta a $DIR"
