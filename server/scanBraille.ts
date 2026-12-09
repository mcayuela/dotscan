import { translateBraille } from "../src/braille/translate.ts";
import { cellsToBraille, correctLine, loadLexicon } from "./lexicon.ts";
import type { ApiError, DetectedLine, Lang, ScanResult } from "../src/types.ts";

export interface ScanConfig {
  /** URL base del microservei OBR (variable d'entorn OBR_SERVICE_URL). */
  obrServiceUrl?: string;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const OBR_TIMEOUT_MS = 120_000;
const LANGS: Lang[] = ["ca", "es", "en"];

function json(body: ScanResult | ApiError | Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
const fail = (error: string, status: number) => json({ error }, status);

function obrBase(config: ScanConfig): string | null {
  const url = config.obrServiceUrl?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

function isDetectedLine(l: unknown): l is DetectedLine {
  const x = l as DetectedLine;
  return (
    !!x &&
    typeof x.lineIndex === "number" &&
    typeof x.brailleUnicode === "string" &&
    !!x.boundingBoxPercent &&
    ["top", "left", "width", "height"].every(
      (k) => typeof (x.boundingBoxPercent as unknown as Record<string, unknown>)[k] === "number",
    )
  );
}

/** POST /api/scan-braille — multipart: `image` (fitxer) + `lang` (ca|es|en). */
export async function handleScan(request: Request, config: ScanConfig): Promise<Response> {
  if (request.method !== "POST") return fail("Mètode no permès. Fes servir POST.", 405);

  const base = obrBase(config);
  if (!base) {
    return fail(
      "El servidor no té configurada la variable OBR_SERVICE_URL (afegeix-la a .env.local i reinicia).",
      500,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("La petició ha de ser multipart/form-data amb els camps 'image' i 'lang'.", 400);
  }

  const lang = String(form.get("lang") ?? "");
  if (!LANGS.includes(lang as Lang)) return fail("Idioma no vàlid. Fes servir ca, es o en.", 400);

  const image = form.get("image");
  if (!(image instanceof File) || image.size === 0) return fail("Falta la imatge (camp 'image').", 400);
  if (!image.type.startsWith("image/")) return fail("El fitxer no és una imatge.", 415);
  if (image.size > MAX_IMAGE_BYTES) return fail("La imatge és massa gran (màxim 15 MB).", 413);

  const upstream = new FormData();
  upstream.append("image", image, image.name || "photo.jpg");

  let res: Response;
  try {
    res = await fetch(`${base}/detect`, {
      method: "POST",
      body: upstream,
      signal: AbortSignal.timeout(OBR_TIMEOUT_MS),
    });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return fail(
      timeout
        ? "El servei OBR ha trigat massa a respondre."
        : `No es pot connectar amb el servei OBR (${base}). Comprova que està engegat.`,
      502,
    );
  }

  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: unknown; error?: unknown };
      detail = String(body.detail ?? body.error ?? "");
    } catch {
      /* cos no JSON */
    }
    return fail(`El servei OBR ha fallat (${res.status})${detail ? `: ${detail}` : ""}`, 502);
  }

  let data: { lines?: unknown };
  try {
    data = (await res.json()) as { lines?: unknown };
  } catch {
    return fail("El servei OBR ha retornat una resposta no vàlida.", 502);
  }
  if (!Array.isArray(data.lines) || !data.lines.every(isDetectedLine)) {
    return fail("El servei OBR ha retornat un format inesperat.", 502);
  }

  const lex = loadLexicon(lang as Lang);
  const result: ScanResult = {
    pageNumber: null,
    lines: data.lines.map((l) => {
      // Amb les alternatives del detector, corregim amb el lèxic de l'idioma (accents, cel·les
      // confoses amb la seva imatge especular, línies llegides del revés). Si el servei no
      // les envia, es tradueix la lectura tal qual.
      let braille = l.brailleUnicode;
      if (l.cells?.length) {
        // Lectures a diverses escales: ens quedem amb la que forma més paraules del lèxic.
        let best: ReturnType<typeof correctLine> | null = null;
        for (const cells of [l.cells, ...(l.variants ?? [])]) {
          if (!cells.length) continue;
          const c = correctLine(cells, lang as Lang, lex);
          if (!best || c.coverage > best.coverage + 0.02) best = c;
        }
        if (best) braille = cellsToBraille(best.cells);
      }
      return {
        lineIndex: l.lineIndex,
        text: translateBraille(braille, lang as Lang),
        brailleUnicode: braille,
        boundingBoxPercent: l.boundingBoxPercent,
      };
    }),
  };
  return json(result);
}

/** GET /api/health — estat del pont i del servei OBR. */
export async function handleHealth(config: ScanConfig): Promise<Response> {
  const base = obrBase(config);
  if (!base) return json({ ok: false, obr: "OBR_SERVICE_URL no configurada" }, 500);
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return json({ ok: res.ok, obr: body }, res.ok ? 200 : 502);
  } catch {
    return json({ ok: false, obr: `No es pot connectar amb ${base}` }, 502);
  }
}

export function handleApi(request: Request, config: ScanConfig): Promise<Response> | null {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/scan-braille") return handleScan(request, config);
  if (pathname === "/api/health") return handleHealth(config);
  if (pathname.startsWith("/api/")) return Promise.resolve(fail("Ruta no trobada.", 404));
  return null;
}
