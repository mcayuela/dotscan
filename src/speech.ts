import type { Lang } from "./types";

const VOICE_LANG: Record<Lang, string> = { ca: "ca-ES", es: "es-ES", en: "en-GB" };

export const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;

/** Llegeix el text en veu alta. Només s'ha de cridar des d'una acció explícita de l'usuari. */
export function speak(text: string, lang: Lang, onEnd: () => void): void {
  if (!speechSupported || !text.trim()) return onEnd();
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = VOICE_LANG[lang];
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(lang));
  if (voice) u.voice = voice;
  u.onend = u.onerror = onEnd;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (speechSupported) window.speechSynthesis.cancel();
}
