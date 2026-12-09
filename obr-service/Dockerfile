FROM python:3.10-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git curl libgl1 libglib2.0-0 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# PyTorch només CPU (molt més lleuger; per a GPU fes servir una imatge base amb CUDA)
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir "setuptools<70" wheel \
 && pip install --no-cache-dir --no-build-isolation albumentations==0.4.5
RUN pip install --no-cache-dir -r requirements.txt

# Angelina Braille Reader + pesos (si ovdv.ru no és accessible, munta el fitxer
# amb `-v /ruta/model.t7:/opt/angelina/weights/model.t7` i treu l'última línia)
COPY setup_angelina.sh .
RUN ANGELINA_DIR=/opt/angelina ./setup_angelina.sh

COPY main.py lines.py ./
ENV ANGELINA_DIR=/opt/angelina OBR_DEVICE=cpu
EXPOSE 8001
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8001"]
