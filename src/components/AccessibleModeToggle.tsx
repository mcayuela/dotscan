import { Accessibility } from "lucide-react";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";

/** Commutador global i persistent del mode accessible (també amb Alt + A). */
export function AccessibleModeToggle() {
  const { isAccessibleMode, toggleAccessibleMode } = useAccessibility();
  const { t } = useAppPrefs();
  const state = isAccessibleMode ? t("enabled") : t("disabled");
  return (
    <button
      type="button"
      className={`a11y-toggle ${isAccessibleMode ? "is-on" : ""}`}
      aria-pressed={isAccessibleMode}
      aria-keyshortcuts="Alt+A"
      data-speak={t("a11y.toggleAria", { state })}
      onClick={toggleAccessibleMode}
    >
      <Accessibility aria-hidden="true" className="icon" />
      <span className="a11y-toggle-text">
        <span className="a11y-toggle-label">{t("a11y.toggle")}:</span>{" "}
        <strong className="a11y-toggle-state">{isAccessibleMode ? t("on") : t("off")}</strong>
      </span>
      <kbd className="a11y-toggle-kbd" aria-hidden="true">
        {t("a11y.shortcut")}
      </kbd>
    </button>
  );
}
