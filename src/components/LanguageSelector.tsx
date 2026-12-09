import type { Lang } from "../types";

const OPTIONS: Array<{ value: Lang; label: string }> = [
  { value: "ca", label: "Català" },
  { value: "es", label: "Castellano" },
  { value: "en", label: "English" },
];

export function LanguageSelector({ value, onChange }: { value: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className="field">
      <span id="lang-label" className="label">Idioma</span>
      <div className="segmented" role="radiogroup" aria-labelledby="lang-label">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={value === o.value ? "on" : ""}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
