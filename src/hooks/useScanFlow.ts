import { useCallback, useRef, useState } from "react";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { prepareImage, toDataUrl, type PreparedImage } from "../imageUtils";
import { historyService, newId } from "../services/historyService";
import { createSamplePage, resolveObrService, type ScanProgress } from "../services/obrService";
import { session } from "../services/session";
import type { RawLine } from "../services/documentBuilder";
import type { ScanDocument, ScanSource } from "../types";
import { useHashRoute } from "./useHashRoute";

export interface ScanFlowState {
  busy: boolean;
  progress: ScanProgress | null;
  error: string | null;
}

/** Orquestra un escaneig: preparar imatge → motor OBR → desar a l'historial → obrir l'estudi. */
export function useScanFlow() {
  const { lang, grade, engine, t } = useAppPrefs();
  const { announce, cue } = useAccessibility();
  const [, navigate] = useHashRoute();
  const [state, setState] = useState<ScanFlowState>({ busy: false, progress: null, error: null });
  const abort = useRef<AbortController | null>(null);
  const lastStage = useRef<string | null>(null);

  const run = useCallback(
    async (getImage: () => Promise<{ image: PreparedImage; known?: RawLine[] }>, source: ScanSource) => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      lastStage.current = null;
      setState({ busy: true, progress: { stage: "prepare", progress: 0 }, error: null });
      announce(t("scan.stage.prepare"), { assertive: false });
      let image: PreparedImage | null = null;
      try {
        const got = await getImage();
        image = got.image;
        // Les pàgines d'exemple porten la seva geometria: sempre es llegeixen amb el motor simulat.
        const service = await resolveObrService(got.known ? "mock" : engine);
        const out = await service.scan(
          { image, lang, grade, source, known: got.known },
          {
            signal: ctrl.signal,
            onProgress: (p) => {
              setState((s) => ({ ...s, progress: p }));
              if (p.stage !== lastStage.current) {
                lastStage.current = p.stage;
                announce(t(`scan.stage.${p.stage}`), { assertive: false, speak: false });
              }
            },
          },
        );
        if (ctrl.signal.aborted) return;
        if (out.lines.length === 0) throw new Error(t("scan.empty"));

        const [full, thumb] = await Promise.all([toDataUrl(image.blob, 1400, 0.82), toDataUrl(image.blob, 240, 0.7)]);
        const firstWords = out.text.replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ");
        const doc: ScanDocument = {
          id: newId(),
          createdAt: Date.now(),
          title: firstWords || t("untitled"),
          lang,
          grade,
          source,
          engine: out.engine,
          image: full,
          thumbnail: thumb,
          imageWidth: image.width,
          imageHeight: image.height,
          lines: out.lines,
          text: out.text,
          confidence: out.confidence,
          durationMs: out.durationMs,
          simulated: out.simulated,
        };
        historyService.save(doc);
        cue("chime");
        session.setPendingAutoRead(doc.id);
        setState({ busy: false, progress: null, error: null });
        navigate({ name: "studio", id: doc.id });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") {
          setState({ busy: false, progress: null, error: null });
          announce(t("scan.cancelled"));
          return;
        }
        const message = e instanceof Error ? e.message : String(e);
        const text = message === t("scan.empty") ? message : t("scan.error", { message });
        setState({ busy: false, progress: null, error: text });
        cue("error");
        announce(text);
      } finally {
        if (image) URL.revokeObjectURL(image.url);
        if (abort.current === ctrl) abort.current = null;
      }
    },
    [announce, cue, engine, grade, lang, navigate, t],
  );

  const scanFile = useCallback(
    (file: File, source: ScanSource) => {
      if (!file.type.startsWith("image/")) {
        setState({ busy: false, progress: null, error: t("home.notImage") });
        announce(t("home.notImage"));
        return;
      }
      void run(async () => ({ image: await prepareImage(file) }), source);
    },
    [run, t, announce],
  );

  const scanSample = useCallback(() => void run(() => createSamplePage(lang), "sample"), [run, lang]);

  const cancel = useCallback(() => abort.current?.abort(), []);

  return { ...state, scanFile, scanSample, cancel };
}
