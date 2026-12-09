import { m } from "framer-motion";
import { Aperture, SwitchCamera, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../components/controls";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { useDialog } from "../hooks/useDialog";

interface Props {
  onClose: () => void;
  onCapture: (file: File) => void;
}

type CamState = "starting" | "ready" | "denied" | "unavailable";

/** Guia del marc: fracció del vídeo on cal posar el text (coincideix amb el CSS .camera-frame). */
const FRAME = { x: 0.08, y: 0.22, w: 0.84, h: 0.56 };
const SAMPLE_W = 120;

/**
 * Cerca punts candidats: píxels més clars o foscos que el seu entorn (com els punts en relleu
 * amb llum lateral). És una guia visual en temps real, no el reconeixement definitiu.
 */
function findDots(data: Uint8ClampedArray, w: number, h: number): Array<[number, number]> {
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  const scored: Array<[number, number, number]> = [];
  const x0 = Math.floor(w * FRAME.x) + 2;
  const x1 = Math.floor(w * (FRAME.x + FRAME.w)) - 2;
  const y0 = Math.floor(h * FRAME.y) + 2;
  const y1 = Math.floor(h * (FRAME.y + FRAME.h)) - 2;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let sum = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) sum += gray[(y + dy) * w + x + dx];
      const d = Math.abs(gray[y * w + x] - sum / 25);
      if (d > 14) scored.push([d, x, y]);
    }
  }
  scored.sort((a, b) => b[0] - a[0]);
  const picked: Array<[number, number]> = [];
  for (const [, x, y] of scored) {
    if (picked.length >= 90) break;
    if (picked.every(([px, py]) => Math.abs(px - x) > 2 || Math.abs(py - y) > 2)) picked.push([x / w, y / h]);
  }
  return picked;
}

export default function CameraScanner({ onClose, onCapture }: Props) {
  const { t } = useAppPrefs();
  const { motionEnabled, announce, cue } = useAccessibility();
  const dialogRef = useDialog<HTMLDivElement>(onClose);
  const video = useRef<HTMLVideoElement>(null);
  const hud = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<CamState>("starting");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [multiCam, setMultiCam] = useState(false);
  const [dotCount, setDotCount] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const captureRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (state === "ready") captureRef.current?.focus();
  }, [state]);

  // Obre la càmera (i la torna a obrir en canviar d'objectiu).
  useEffect(() => {
    let cancelled = false;
    setState("starting");
    announce(t("camera.starting"), { assertive: false });
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unavailable");
      announce(t("camera.unavailable"));
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((tr) => tr.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => undefined);
        }
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setMultiCam(devices.filter((d) => d.kind === "videoinput").length > 1);
        setState("ready");
        announce(t("camera.ready"));
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
        setState(denied ? "denied" : "unavailable");
        announce(denied ? t("camera.denied") : t("camera.unavailable"));
        cue("error");
      });
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((tr) => tr.stop());
      stream.current = null;
    };
  }, [facing, announce, cue, t]);

  // HUD: anàlisi a ~8 fps en una còpia petita del vídeo i dibuix a 60 fps amb requestAnimationFrame.
  useEffect(() => {
    if (state !== "ready") return;
    const v = video.current;
    const c = hud.current;
    if (!v || !c) return;
    const sample = document.createElement("canvas");
    const sctx = sample.getContext("2d", { willReadFrequently: true })!;
    const ctx = c.getContext("2d")!;
    let dots: Array<[number, number]> = [];
    let raf = 0;
    let lastAnalysis = 0;
    let lastCount = -1;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!v.videoWidth) return;
      if (now - lastAnalysis > 125) {
        lastAnalysis = now;
        const h = Math.round((SAMPLE_W * v.videoHeight) / v.videoWidth);
        sample.width = SAMPLE_W;
        sample.height = h;
        sctx.drawImage(v, 0, 0, SAMPLE_W, h);
        dots = findDots(sctx.getImageData(0, 0, SAMPLE_W, h).data, SAMPLE_W, h);
        const bucket = Math.round(dots.length / 5) * 5;
        if (bucket !== lastCount) {
          lastCount = bucket;
          setDotCount(bucket);
        }
      }
      const rect = c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== Math.round(rect.width * dpr)) {
        c.width = Math.round(rect.width * dpr);
        c.height = Math.round(rect.height * dpr);
      }
      ctx.clearRect(0, 0, c.width, c.height);
      if (!motionEnabled) return; // Mode accessible / moviment reduït: sense punts animats.
      // El vídeo es mostra amb object-fit: cover: cal traslladar les coordenades.
      const scale = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
      const ox = (c.width - v.videoWidth * scale) / 2;
      const oy = (c.height - v.videoHeight * scale) / 2;
      const pulse = 0.65 + 0.35 * Math.sin(now / 220);
      ctx.fillStyle = `rgba(252, 201, 30, ${0.55 + 0.35 * pulse})`;
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 1.2 * dpr;
      for (const [x, y] of dots) {
        const px = ox + x * v.videoWidth * scale;
        const py = oy + y * v.videoHeight * scale;
        ctx.beginPath();
        ctx.arc(px, py, (3 + pulse * 1.5) * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [state, motionEnabled]);

  const capture = useCallback(() => {
    const v = video.current;
    if (!v || state !== "ready" || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    cue("click");
    c.toBlob((b) => b && onCapture(new File([b], `camera-${Date.now()}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.92);
  }, [state, onCapture, cue]);

  const message = state === "starting" ? t("camera.starting") : state === "denied" ? t("camera.denied") : state === "unavailable" ? t("camera.unavailable") : null;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <m.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-title"
        aria-describedby="camera-guide"
        className="modal camera-modal"
        initial={motionEnabled ? { opacity: 0, y: 40, scale: 0.97 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
      >
        <div className="modal-head">
          <h2 id="camera-title">{t("camera.title")}</h2>
          <Button variant="ghost" className="icon-btn" onClick={onClose} aria-label={t("close")}>
            <X aria-hidden="true" className="icon" />
          </Button>
        </div>
        <div className="camera-stage">
          <video ref={video} playsInline muted aria-hidden="true" className="camera-video" />
          <canvas ref={hud} className="camera-hud" aria-hidden="true" />
          <div className="camera-frame" aria-hidden="true">
            {motionEnabled && state === "ready" && <span className="frame-scanline" />}
          </div>
          {message && (
            <p className="camera-message" role="status">
              {message}
            </p>
          )}
          {state === "ready" && (
            <span className="camera-dots" aria-hidden="true">
              {t("camera.dots", { count: dotCount })}
            </span>
          )}
        </div>
        <p id="camera-guide" className="camera-guide">
          {t("camera.guide")}
        </p>
        <div className="camera-actions">
          {multiCam && (
            <Button onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}>
              <SwitchCamera aria-hidden="true" className="icon" /> {t("camera.switch")}
            </Button>
          )}
          <Button variant="primary" size="lg" ref={captureRef} className="capture-btn" onClick={capture} disabled={state !== "ready"} data-autofocus>
            <Aperture aria-hidden="true" className="icon" /> {t("camera.capture")}
          </Button>
        </div>
      </m.div>
    </div>
  );
}
