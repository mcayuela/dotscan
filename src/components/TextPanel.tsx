import { useState } from "react";
import { speechSupported } from "../speech";

interface Props {
  text: string;
  speaking: boolean;
  onSpeak: () => void;
  onStop: () => void;
}

export function TextPanel({ text, speaking, onSpeak, onStop }: Props) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* el text és seleccionable igualment */
    }
  };

  return (
    <section className="field" aria-label="Text extret">
      <span className="label">Text extret</span>
      <textarea readOnly value={text} rows={8} placeholder="Aquí apareixerà el text un cop processada la foto." />
      <div className="row">
        <button type="button" className="btn" disabled={!text} onClick={copy}>
          {copied ? "✔ Copiat" : "Copia"}
        </button>
        {speaking ? (
          <button type="button" className="btn" onClick={onStop}>
            ⏹ Atura la veu
          </button>
        ) : (
          <button type="button" className="btn" disabled={!text || !speechSupported} onClick={onSpeak}>
            🔊 Llegeix en veu alta
          </button>
        )}
      </div>
      {!speechSupported && <p className="hint">Aquest navegador no admet la lectura en veu alta.</p>}
    </section>
  );
}
