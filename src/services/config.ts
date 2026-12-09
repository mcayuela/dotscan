export type EnginePreference = "auto" | "mock" | "api";

/**
 * Preferència per defecte del motor OBR. Es pot fixar en temps de build amb
 * VITE_OBR_MODE=mock|api|auto. "auto" fa servir el backend real (/api/scan-braille)
 * si /api/health respon que el servei OBR està connectat, i la simulació si no.
 */
export const DEFAULT_ENGINE: EnginePreference = (() => {
  const v = (import.meta.env.VITE_OBR_MODE as string | undefined)?.toLowerCase();
  return v === "mock" || v === "api" ? v : "auto";
})();

export const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/+$/, "");
