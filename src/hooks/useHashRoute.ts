import { useCallback, useSyncExternalStore } from "react";

export type Route =
  | { name: "home" }
  | { name: "studio"; id: string | null }
  | { name: "history" }
  | { name: "settings" };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "scan") return { name: "studio", id: parts[1] ? decodeURIComponent(parts[1]) : null };
  if (parts[0] === "history") return { name: "history" };
  if (parts[0] === "settings") return { name: "settings" };
  return { name: "home" };
}

export function routeHref(route: Route): string {
  switch (route.name) {
    case "studio":
      return route.id ? `#/scan/${encodeURIComponent(route.id)}` : "#/scan";
    case "history":
      return "#/history";
    case "settings":
      return "#/settings";
    default:
      return "#/";
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/** Encaminador mínim basat en el hash: funciona en qualsevol servidor estàtic i sense dependències. */
export function useHashRoute(): [Route, (route: Route) => void] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const navigate = useCallback((route: Route) => {
    window.location.hash = routeHref(route);
  }, []);
  return [parseHash(hash), navigate];
}
