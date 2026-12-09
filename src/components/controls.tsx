import { m } from "framer-motion";
import { forwardRef, memo, useId, useRef } from "react";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";

// ───────────────────────────── Botó tàctil ─────────────────────────────

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "lg";
};

/** Botó amb resposta tàctil (escala en prémer) només quan les animacions estan permeses. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className = "", type = "button", ...rest },
  ref,
) {
  const { motionEnabled } = useAccessibility();
  const cls = `btn btn-${variant} btn-${size} ${className}`;
  if (!motionEnabled) return <button ref={ref} type={type} className={cls} {...rest} />;
  const { onAnimationStart: _a, onDrag: _d, onDragStart: _ds, onDragEnd: _de, ...motionSafe } = rest;
  return (
    <m.button
      ref={ref}
      type={type}
      className={cls}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      {...motionSafe}
    />
  );
});

// ───────────────────────────── Grup segmentat (radiogroup) ─────────────────────────────

export interface SegmentOption<T extends string | number> {
  value: T;
  label: React.ReactNode;
  hint?: string;
  /** Text per a la veu i els lectors de pantalla si `label` no és text. */
  speak?: string;
  lang?: string;
}

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
  className?: string;
  hideLabel?: boolean;
}

/** Grup de botons de ràdio amb tabulació itinerant: Tab entra al grup, les fletxes canvien l'opció. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className = "", hideLabel }: SegmentedProps<T>) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value);
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % options.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + options.length) % options.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = options.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(options[next].value);
    ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
  return (
    <div className={`field ${className}`}>
      <span id={id} className={hideLabel ? "sr-only" : "field-label"}>
        {label}
      </span>
      <div ref={ref} role="radiogroup" aria-labelledby={id} className="segmented" onKeyDown={onKeyDown}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              lang={o.lang}
              aria-label={o.speak}
              className={`segment ${on ? "is-on" : ""}`}
              onClick={() => onChange(o.value)}
            >
              <span className="segment-label">{o.label}</span>
              {o.hint && <span className="segment-hint">{o.hint}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ───────────────────────────── Interruptor ─────────────────────────────

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  description?: string;
}

export function Switch({ label, checked, onChange, description }: SwitchProps) {
  const id = useId();
  return (
    <div className="switch-row">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={description ? `${id}-d` : undefined}
        className={`switch ${checked ? "is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" aria-hidden="true" />
      </button>
      <span className="switch-text">
        <span id={`${id}-l`} className="switch-label" onClick={() => onChange(!checked)}>
          {label}
        </span>
        {description && (
          <span id={`${id}-d`} className="switch-desc">
            {description}
          </span>
        )}
      </span>
    </div>
  );
}

// ───────────────────────────── Control lliscant ─────────────────────────────

interface RangeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}

export function RangeField({ label, value, min, max, step, onChange, format = (v) => String(v) }: RangeProps) {
  const id = useId();
  const text = format(value);
  return (
    <div className="field range-field">
      <label htmlFor={id} className="field-label">
        {label} <output htmlFor={id}>{text}</output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--fill": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

// ───────────────────────────── Insígnia de confiança ─────────────────────────────

export function confidenceLevel(c: number | null): "high" | "medium" | "low" | "unknown" {
  if (c === null) return "unknown";
  return c >= 0.9 ? "high" : c >= 0.75 ? "medium" : "low";
}

export const ConfidenceBadge = memo(function ConfidenceBadge({ value, compact }: { value: number | null; compact?: boolean }) {
  const { t } = useAppPrefs();
  const level = confidenceLevel(value);
  const levelText = t(`conf.${level}`);
  const percent = value === null ? "—" : `${Math.round(value * 100)}%`;
  return (
    <span className={`conf-badge is-${level}`} aria-label={t("conf.aria", { level: levelText, percent })} role="img">
      <span className="conf-dot" aria-hidden="true" />
      <span aria-hidden="true">{compact ? percent : `${levelText} · ${percent}`}</span>
    </span>
  );
});

// ───────────────────────────── Ona d'àudio (decorativa) ─────────────────────────────

export const Waveform = memo(function Waveform({ active }: { active: boolean }) {
  return (
    <span className={`waveform ${active ? "is-active" : ""}`} aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} style={{ animationDelay: `${(i % 6) * 90}ms` }} />
      ))}
    </span>
  );
});
