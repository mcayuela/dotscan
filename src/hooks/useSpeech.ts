import { useCallback, useSyncExternalStore } from "react";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { SPEECH_LANG } from "../i18n/strings";
import { ttsService, type TtsState } from "../services/ttsService";
import type { Lang } from "../types";

/** Estat i accions de veu amb els ajustos de l'usuari (veu, velocitat, to) ja aplicats. */
export function useSpeech() {
  const { settings } = useAccessibility();
  const { lang: uiLang } = useAppPrefs();
  const state: TtsState = useSyncExternalStore(ttsService.subscribe, ttsService.getState, ttsService.getState);

  const opts = useCallback(
    (lang: Lang = uiLang) => ({
      lang: SPEECH_LANG[lang],
      voiceURI: settings.voiceURI,
      rate: settings.rate,
      pitch: settings.pitch,
    }),
    [settings.voiceURI, settings.rate, settings.pitch, uiLang],
  );

  const read = useCallback(
    (text: string, trackId: string, lang?: Lang, extra?: { interrupt?: boolean; onEnd?: () => void }) =>
      ttsService.speak(text, { ...opts(lang), trackId, ...extra }),
    [opts],
  );
  const say = useCallback((text: string, lang?: Lang) => ttsService.speak(text, opts(lang)), [opts]);
  const spell = useCallback((word: string, lang?: Lang) => ttsService.spell(word, opts(lang)), [opts]);

  return {
    supported: ttsService.supported,
    state,
    read,
    say,
    spell,
    pause: ttsService.pause,
    resume: ttsService.resume,
    stop: ttsService.stop,
    repeat: () => ttsService.repeat(),
  };
}

export function useVoices(): SpeechSynthesisVoice[] {
  return useSyncExternalStore(ttsService.subscribeVoices, ttsService.getVoices, ttsService.getVoices);
}
