/**
 * Servei de veu sobre la Web Speech API (window.speechSynthesis).
 *
 * - Divideix els textos llargs en fragments (Chrome talla les locucions de més de ~15 s).
 * - Exposa l'estat (parlant/pausa) i la posició de la paraula actual per ressaltar-la.
 * - Les lectures "seguides" (documents) es distingeixen dels avisos curts de la interfície.
 */

export type TtsStatus = "idle" | "speaking" | "paused";

export interface TtsState {
  status: TtsStatus;
  /** Identificador de la lectura seguida actual (p. ex. id del document), o null. */
  trackId: string | null;
  /** Posició (en caràcters) de la paraula que s'està llegint dins del text seguit. */
  charIndex: number;
  charLength: number;
}

export interface SpeakOptions {
  /** BCP 47, p. ex. "ca-ES". */
  lang: string;
  voiceURI?: string | null;
  rate?: number;
  pitch?: number;
  /** Talla el que s'estigui dient (per defecte sí). */
  interrupt?: boolean;
  /** Si es dona, la lectura es "segueix": l'estat exposa la paraula actual. */
  trackId?: string;
  onEnd?: () => void;
}

const supported = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

let state: TtsState = { status: "idle", trackId: null, charIndex: 0, charLength: 0 };
const listeners = new Set<() => void>();
let voices: SpeechSynthesisVoice[] = [];
const voiceListeners = new Set<() => void>();
let generation = 0;
let last: { text: string; opts: SpeakOptions } | null = null;

function setState(patch: Partial<TtsState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function loadVoices() {
  if (!supported) return;
  voices = window.speechSynthesis.getVoices();
  voiceListeners.forEach((l) => l());
}
if (supported) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

/** Talla el text en fragments ≤ max caràcters per frases/línies, conservant-ne la posició. */
function chunk(text: string, max = 180): Array<{ text: string; offset: number }> {
  const out: Array<{ text: string; offset: number }> = [];
  const re = /[^.!?;:\n]+[.!?;:\n]*\s*/g;
  let buf = "";
  let bufStart = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let piece = m[0];
    let pieceStart = m.index;
    if (buf && buf.length + piece.length > max) {
      out.push({ text: buf, offset: bufStart });
      buf = "";
    }
    // Una sola frase massa llarga: es talla per espais.
    while (piece.length > max) {
      const cut = piece.lastIndexOf(" ", max) > 0 ? piece.lastIndexOf(" ", max) : max;
      out.push({ text: piece.slice(0, cut), offset: pieceStart });
      piece = piece.slice(cut);
      pieceStart += cut;
    }
    if (!buf) bufStart = pieceStart;
    buf += piece;
  }
  if (buf.trim()) out.push({ text: buf, offset: bufStart });
  return out.filter((c) => c.text.trim());
}

export function pickVoice(lang: string, voiceURI?: string | null): SpeechSynthesisVoice | undefined {
  const prefix = lang.slice(0, 2).toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const byUri = voiceURI ? voices.find((v) => v.voiceURI === voiceURI) : undefined;
  if (byUri && norm(byUri).startsWith(prefix)) return byUri;
  const exact = voices.filter((v) => norm(v) === lang.toLowerCase());
  const loose = voices.filter((v) => norm(v).startsWith(prefix));
  const pool = exact.length ? exact : loose;
  return pool.find((v) => v.localService) ?? pool.find((v) => v.default) ?? pool[0];
}

export const ttsService = {
  supported,

  getState: (): TtsState => state,
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },

  getVoices: (): SpeechSynthesisVoice[] => voices,
  subscribeVoices(l: () => void): () => void {
    voiceListeners.add(l);
    return () => voiceListeners.delete(l);
  },

  speak(text: string, opts: SpeakOptions): void {
    if (!supported || !text.trim()) {
      opts.onEnd?.();
      return;
    }
    const synth = window.speechSynthesis;
    const interrupt = opts.interrupt ?? true;
    if (interrupt) {
      generation++;
      synth.cancel();
    }
    const gen = generation;
    if (opts.trackId) {
      last = { text, opts };
      setState({ status: "speaking", trackId: opts.trackId, charIndex: 0, charLength: 0 });
    } else if (interrupt && state.status !== "idle") {
      setState({ status: "idle", trackId: null, charIndex: 0, charLength: 0 });
    }

    const voice = pickVoice(opts.lang, opts.voiceURI);
    const parts = chunk(text);
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part.text);
      u.lang = voice?.lang ?? opts.lang;
      if (voice) u.voice = voice;
      u.rate = opts.rate ?? 1;
      u.pitch = opts.pitch ?? 1;
      if (opts.trackId) {
        u.onboundary = (e) => {
          if (gen !== generation || e.name === "sentence") return;
          const start = part.offset + e.charIndex;
          const len = e.charLength || (/^\S+/.exec(part.text.slice(e.charIndex))?.[0].length ?? 0);
          setState({ charIndex: start, charLength: len });
        };
      }
      if (i === parts.length - 1) {
        u.onend = u.onerror = () => {
          if (gen !== generation) return;
          if (opts.trackId && state.trackId === opts.trackId) {
            setState({ status: "idle", trackId: null, charIndex: 0, charLength: 0 });
          }
          opts.onEnd?.();
        };
      }
      synth.speak(u);
    });
  },

  pause(): void {
    if (!supported || state.status !== "speaking") return;
    window.speechSynthesis.pause();
    setState({ status: "paused" });
  },

  resume(): void {
    if (!supported || state.status !== "paused") return;
    window.speechSynthesis.resume();
    setState({ status: "speaking" });
  },

  stop(): void {
    if (!supported) return;
    generation++;
    window.speechSynthesis.cancel();
    setState({ status: "idle", trackId: null, charIndex: 0, charLength: 0 });
  },

  /** Torna a llegir l'última lectura seguida des del principi. */
  repeat(): boolean {
    if (!last) return false;
    this.speak(last.text, last.opts);
    return true;
  },

  /** Lletreja una paraula: cada lletra per separat, a un ritme més lent. */
  spell(word: string, opts: SpeakOptions): void {
    const letters = Array.from(word.replace(/\s+/g, "")).join(". ");
    this.speak(letters, { ...opts, rate: Math.max(0.5, (opts.rate ?? 1) * 0.75), trackId: undefined });
  },
};
