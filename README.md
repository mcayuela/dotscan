# DotScan (Demo)

> **Estat del projecte: Demo / Prototip en desenvolupament.** Aquesta aplicació es troba en fase de proves i validació. Està construïda amb suport d'eines d'IA i **pot no donar sempre les millors respostes o la màxima precisió** en fotografies reals de Braille.

**DotScan** és una aplicació web *responsive* dissenyada per facilitar la lectura i traducció de text en **Braille de 6 punts** a partir d'una fotografia, amb opcions de superposició visual i accessibilitat pensades per a persones amb baixa visió i entorns educatius.

---

## Per què he decidit fer DotScan

A les aules i entorns d'aprenentatge inclusiu, l'alumnat que treballa en Braille conviu amb docents i familiars que sovint no dominen la lectura tàctil ni visual del sistema Braille. Això pot allargar la revisió de tasques o exercicis i crear barreres quotidianes de comunicació.

A més, l'interès per l'accessibilitat —molt vinculat a la realitat de les persones amb baixa visió i als recursos de suport educatiu— em va impulsar a plantejar una eina que ajudi a acostar el contingut en Braille al text escrit i a l'àudio de manera senzilla, intuïtiva i adaptable.

Com que es tracta d'una **demo**, l'objectiu actual és validar el flux d'ús, la interfície *responsive*, la superposició sobre la imatge i les opcions d'accessibilitat abans d'afinar el motor de reconeixement en profunditat.

---

## Com funciona

1. **Captura o pujada d'imatge:** l'usuari fa una foto amb la càmera en directe (amb una guia de detecció de punts), arrossega o tria una imatge, o prova una pàgina d'exemple. El reconeixement comença en triar la imatge.
2. **Detecció i traducció (`ca`, `es`, `en`):** el sistema processa la imatge per identificar-ne el contingut en Braille i traduir-lo a català, castellà o anglès.
3. **Visualització superposada sobre la foto:** sobre la mateixa imatge es poden alternar diferents capes (text detectat, text traduït i Braille) i ajustar-ne l'**opacitat** per continuar veient el relleu del paper a sota.
4. **Extracció i lectura en veu alta:** el text es pot consultar, copiar, baixar (.TXT / .BRF) i escoltar amb síntesi de veu (pausa, repetició, lletrejar, velocitat i to). La lectura automàtica només s'activa amb el **mode accessible** i es pot desactivar als ajustos.
5. **Mode accessible (Alt + A):** transforma tota la interfície sense recarregar: alt contrast ≥ 7:1 (groc sobre negre, fosc o clar), text 130–200% amb Atkinson Hyperlegible, objectius de 56 px, sense animacions, anuncis per veu dels canvis de pantalla i dels controls en rebre el focus, i sons/vibració de confirmació.

---

## Ús d'IA i limitacions actuals (Demo)

* **Desenvolupament assistit per IA:** el codi, la iteració de components i parts del pipeline s'han elaborat i provat amb l'ajuda d'assistents d'IA.
* **Precisió en proves:** la lectura òptica de Braille en fotografies reals (ombres, il·luminació, perspectiva, textura del paper o anotacions) és un repte tècnic complex. En aquesta versió de demo **pot haver-hi errors de reconeixement, desalineacions o traduccions imperfectes**.
* **No és un producte final tancat:** tant la precisió del reconeixement com el comportament de certes vistes estan en evolució i no s'han de prendre com a definitius.

---

## Estructura

```
dotscan/
├── src/                          Frontend (React + TypeScript, una sola app responsive)
│   ├── App.tsx                   Esquelet: barra superior, navegació, rutes amb càrrega diferida
│   ├── context/                  AppPrefsContext (idioma, grau, motor) i AccessibilityContext (mode accessible, veu, anuncis)
│   ├── pages/                    HomePage, CameraScanner, ReaderStudioPage, HistoryPage, SettingsPage
│   ├── components/               BrailleOverlay, ReaderText, ReaderControls, controls, NavBar, TopBar...
│   ├── hooks/                    useSpeech, useScanFlow, useHashRoute, useDialog, useHistory...
│   ├── services/                 obrService (simulat + real), ttsService, historyService, exportService (.BRF), audioCues
│   ├── i18n/strings.ts           Textos de la interfície en ca/es/en
│   ├── styles/                   tokens.css (sistema de disseny), app.css, accessible.css
│   ├── braille/                  Traductor Braille propi: cells.ts, tables.ts (ca/es/en), translate.ts + tests
│   └── api.ts, imageUtils.ts, types.ts
├── server/                       Backend de l'app: POST /api/scan-braille, GET /api/health
├── obr-service/                  Microservei Python (FastAPI) de detecció de Braille
└── setup-windows.ps1             Instal·la-ho tot i arrenca-ho a Windows
```

**Motor de reconeixement (`src/services/obrService.ts`).** Hi ha dos motors amb la mateixa interfície:
`apiObrService` (crida `/api/scan-braille`, és a dir, el servei OBR real) i `mockObrService` (simulació amb etapes,
confiances i caixes de cel·les). Per defecte (`auto`) es fa servir el real si `GET /api/health` respon `ok`, i la
simulació si no. Es pot forçar amb `VITE_OBR_MODE=mock|api|auto` en temps de build o des d'Ajustos. Quan la
simulació llegeix una foto real, el text és d'exemple i l'estudi ho avisa clarament; les «pàgines d'exemple» es
generen amb la seva geometria i sí que coincideixen amb la imatge. `VITE_API_BASE` permet apuntar a un backend en un altre origen.

**Historial.** Els escanejos (text, cel·les, confiança i una còpia reduïda de la imatge) es desen a `localStorage`
d'aquest navegador; si s'omple, primer s'esborren les imatges dels més antics.

**Detector.** Les imatges es processen amb una xarxa neuronal YOLOv8 que detecta cada cel·la de 6 punts i en
classifica el patró (64 classes = màscara de punts). Pesos: [DotNeuralNet](https://github.com/snoop2head/DotNeuralNet)
(MIT), entrenats amb els datasets Angelina, DSBI i imatges reals. Es va provar primer Angelina Braille Reader, però els
seus pesos ja no es poden descarregar (l'enllaç oficial retorna 404). Nota de llicència: la llibreria `ultralytics` és AGPL-3.0.

**Correcció amb lèxic (`server/lexicon.ts`).** El detector comet errors sistemàtics en papers per les dues cares
(interpoint): confon una cel·la amb la seva **imatge especular** (e↔i, o↔ó, ⠨ llegit com `k`...), perd un punt
o duplica una cel·la, o llegeix una línia del darrere (invertida). El servei OBR retorna, per cel·la, les
alternatives amb la seva confiança; el backend busca per a cada paraula la paraula real del lèxic de l'idioma
(`server/lexicon/{ca,es,en}.txt`, vegeu `NOTICE.md`) més probable i tria el sentit de lectura de cada línia.
Només es canvien les paraules que no són al lèxic. Regenerar les llistes: `python scripts/build_lexicon.py`.

**Flux:** foto (redimensionada i orientada al navegador) → `POST /api/scan-braille` (`image` + `lang`) →
`POST {OBR_SERVICE_URL}/detect` → línies `{lineIndex, brailleUnicode, boundingBoxPercent}` →
traducció a `ca`/`es`/`en` → JSON `{ pageNumber: null, lines: [{lineIndex, text, brailleUnicode, boundingBoxPercent}] }`.
Si després de processar canvies d'idioma, el text es retradueix al navegador a partir del Braille ja detectat (no es relança la detecció).

## Posada en marxa en local

Cal Node 20+ (provat amb 22) i, per al servei OBR, Python 3.10 (recomanat; Angelina fa servir llibreries antigues).

### Windows (tot automàtic)

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
```

### 1. Servei OBR (manual, Linux/macOS)

```bash
cd obr-service
python3 -m venv .venv && source .venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
./download_weights.sh          # descarrega i verifica weights/yolov8_braille.pt
uvicorn main:app --host 0.0.0.0 --port 8001
```

Comprova-ho amb `curl localhost:8001/health` (`{"status":"ok",...}`; si falta el model, retorna 503 amb el motiu).
Alternativa amb Docker: `docker build -t dotscan-obr obr-service && docker run -p 8001:8001 dotscan-obr`.
Ajustos opcionals (variables d'entorn del servei): `OBR_CONF` (confiança, 0.15), `OBR_IMGSZ` (640; puja-ho a 960–1280 per a pàgines denses).

### 2. Frontend + backend de l'app

```bash
npm install
cp .env.example .env.local     # OBR_SERVICE_URL=http://localhost:8001 (només servidor, mai al navegador)
npm run dev -- --host
```

### 3. Provar-ho des del mòbil

Amb el mòbil a la mateixa Wi‑Fi, obre la URL `Network` que mostra Vite (p. ex. `http://192.168.1.20:5173`).
«Escaneig amb càmera» obre la càmera en directe. Nota: algunes versions de navegador només deixen fer servir la càmera
des d'`https` o `localhost`; si no s'obre, fes servir «Puja una imatge» (galeria) o serveix l'app amb HTTPS.

### Proves

```bash
npm test                                # traductor Braille (sense fotos)
cd obr-service && pytest test_lines.py  # agrupació de cel·les en línies/espais
```

### Notes de precisió

* Detecció: la foto ha de tenir el text dret i ben il·luminat (les línies s'agrupen per bandes horitzontals). El model comet errors en alguns patrons: no és infal·lible. En fotos de pàgines per les dues cares (interpoint), amb poca resolució o molt inclinades, el detector perd moltes cel·les i la lectura és poc fiable.
* Les taules de `src/braille/tables.ts` (cel·les d'accents catalans, `l·l`, puntuació) estan concentrades en un sol fitxer
  perquè es puguin contrastar amb el codi oficial ONCE/CBE i ajustar-ne qualsevol cel·la sense tocar la lògica.
* En lectura s'accepten tant ⠠ (punt 6) com ⠨ (punts 4‑6) com a signe de majúscula en català i castellà.

