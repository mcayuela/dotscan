import { API_BASE } from "./services/config";
import type { ApiError, Lang, ScanResult } from "./types";

/** Envia la imatge al backend de l'app (/api/scan-braille). Ara el crida `obrService` (motor "api"). */
export async function scanBraille(image: Blob, lang: Lang, signal?: AbortSignal): Promise<ScanResult> {
  const form = new FormData();
  form.append("image", image, "photo.jpg");
  form.append("lang", lang);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/scan-braille`, { method: "POST", body: form, signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new Error("No es pot connectar amb el servidor de DotScan.");
  }
  const body = (await res.json().catch(() => null)) as ScanResult | ApiError | null;
  if (!res.ok || !body || "error" in body) {
    throw new Error((body && "error" in body && body.error) || `Error del servidor (${res.status}).`);
  }
  return body;
}
