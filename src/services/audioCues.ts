/** Sons curts amb la Web Audio API i vibració (navigator.vibrate) com a confirmació. */

export type Cue = "chime" | "click" | "error";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(ac: AudioContext, freq: number, start: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, ac.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur + 0.02);
}

export function playCue(cue: Cue): void {
  const ac = audio();
  if (!ac) return;
  if (cue === "chime") {
    tone(ac, 784, 0, 0.22, 0.12); // Sol
    tone(ac, 1175, 0.12, 0.35, 0.1); // Re
  } else if (cue === "click") {
    tone(ac, 1800, 0, 0.04, 0.06, "triangle");
  } else {
    tone(ac, 260, 0, 0.18, 0.12, "triangle");
    tone(ac, 196, 0.16, 0.26, 0.12, "triangle");
  }
}

const PATTERNS: Record<Cue, number | number[]> = { chime: [30, 60, 30], click: 12, error: [80, 60, 80] };

export function vibrate(cue: Cue): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(PATTERNS[cue]);
    } catch {
      /* alguns navegadors ho bloquegen sense gest de l'usuari */
    }
  }
}
