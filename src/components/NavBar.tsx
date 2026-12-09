import { BookOpenText, History, House, Settings2 } from "lucide-react";
import { useRef } from "react";
import { useAppPrefs } from "../context/AppPrefsContext";
import { routeHref, type Route } from "../hooks/useHashRoute";

interface Props {
  route: Route;
  lastScanId: string | null;
}

/** Navegació principal: barra inferior en mòbil, lateral en escriptori. Fletxes per moure's. */
export function NavBar({ route, lastScanId }: Props) {
  const { t } = useAppPrefs();
  const ref = useRef<HTMLUListElement>(null);
  const items: Array<{ route: Route; label: string; Icon: typeof House }> = [
    { route: { name: "home" }, label: t("nav.home"), Icon: House },
    { route: { name: "studio", id: lastScanId }, label: t("nav.reader"), Icon: BookOpenText },
    { route: { name: "history" }, label: t("nav.history"), Icon: History },
    { route: { name: "settings" }, label: t("nav.settings"), Icon: Settings2 },
  ];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const links = Array.from(ref.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    e.preventDefault();
    const n = links.length;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? n - 1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n;
    links[next].focus();
  };

  return (
    <nav className="navbar" aria-label={t("nav.label")}>
      <ul ref={ref} onKeyDown={onKeyDown}>
        {items.map(({ route: r, label, Icon }) => {
          const current = r.name === route.name;
          return (
            <li key={r.name}>
              <a href={routeHref(r)} className="nav-link" aria-current={current ? "page" : undefined}>
                <Icon aria-hidden="true" className="icon" />
                <span>{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
