import { Cpu, FlaskConical, Loader2 } from "lucide-react";
import { useAppPrefs } from "../context/AppPrefsContext";

export function EngineBadge() {
  const { engineStatus, t } = useAppPrefs();
  const label = engineStatus === "checking" ? t("engine.checking") : engineStatus === "api" ? t("engine.api") : t("engine.mock");
  const Icon = engineStatus === "checking" ? Loader2 : engineStatus === "api" ? Cpu : FlaskConical;
  return (
    <a href="#/settings" className={`engine-badge is-${engineStatus}`} aria-label={t("engine.badgeAria", { engine: label })}>
      <Icon aria-hidden="true" className="icon" />
      <span>{label}</span>
    </a>
  );
}
