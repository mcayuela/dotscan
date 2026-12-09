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
  for u in "$WEIGHTS_URL" http://angelina-reader.ovdv.ru/retina_chars_eced60.clr.008; do
    curl -fL "$u" -o "$DIR/weights/model.t7" && break || rm -f "$DIR/weights/model.t7"
  done
  [ -s "$DIR/weights/model.t7" ] || { echo "No s'han pogut descarregar els pesos; copia'ls a $DIR/weights/model.t7" >&2; exit 1; }
fi
echo "Angelina llesta a $DIR"
