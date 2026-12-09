import { useRef } from "react";

interface Props {
  onFile: (file: File) => void;
  disabled?: boolean;
}

/** Dos camins cap a la mateixa foto: fer-la amb la càmera (mòbil) o pujar-la de la galeria/disc. */
export function ImageInput({ onFile, disabled }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet tornar a triar la mateixa foto
    if (file) onFile(file);
  };

  return (
    <div className="field">
      <span className="label">Foto</span>
      <div className="row">
        <button type="button" className="btn" disabled={disabled} onClick={() => camera.current?.click()}>
          📷 Fes una foto
        </button>
        <button type="button" className="btn" disabled={disabled} onClick={() => upload.current?.click()}>
          🖼️ Puja una foto
        </button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={handle} />
      <input ref={upload} type="file" accept="image/*" hidden onChange={handle} />
    </div>
  );
}
