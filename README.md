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

1. **Captura o pujada d'imatge:** l'usuari carrega una fotografia o en fa una des del dispositiu i inicia el processament manualment.
2. **Detecció i traducció (`ca`, `es`, `en`):** el sistema processa la imatge per identificar-ne el contingut en Braille i traduir-lo a català, castellà o anglès.
3. **Visualització superposada sobre la foto:** sobre la mateixa imatge es poden alternar diferents capes (text detectat, text traduït i Braille) i ajustar-ne l'**opacitat** per continuar veient el relleu del paper a sota.
4. **Extracció i lectura en veu alta sota demanda:** el text es pot consultar, copiar/extreure i escoltar mitjançant síntesi de veu quan l'usuari ho demani (sense accions automàtiques no sol·licitades).
5. **Accessibilitat per a baixa visió:** inclou un accés d'accessibilitat que permet activar un mode més adaptat i configurar paràmetres visuals com el color de ressaltat, el color de fons i l'opacitat.

---

## Ús d'IA i limitacions actuals (Demo)

* **Desenvolupament assistit per IA:** el codi, la iteració de components i parts del pipeline s'han elaborat i provat amb l'ajuda d'assistents d'IA.
* **Precisió en proves:** la lectura òptica de Braille en fotografies reals (ombres, il·luminació, perspectiva, textura del paper o anotacions) és un repte tècnic complex. En aquesta versió de demo **pot haver-hi errors de reconeixement, desalineacions o traduccions imperfectes**.
* **No és un producte final tancat:** tant la precisió del reconeixement com el comportament de certes vistes estan en evolució i no s'han de prendre com a definitius.

---

## Posada en marxa en local

```bash
npm install
npm run dev -- --host
