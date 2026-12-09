import { AnimatePresence, domAnimation, LazyMotion, m, MotionConfig } from "framer-motion";
import { lazy, Suspense, useEffect, useRef } from "react";
import { NavBar } from "./components/NavBar";
import { TopBar } from "./components/TopBar";
import { AccessibilityProvider, useAccessibility } from "./context/AccessibilityContext";
import { AppPrefsProvider, useAppPrefs } from "./context/AppPrefsContext";
import { useHashRoute, type Route } from "./hooks/useHashRoute";
import { useHistory } from "./hooks/useHistory";
import type { StringKey } from "./i18n/strings";
import HomePage from "./pages/HomePage";
import { session } from "./services/session";

// Vistes pesants carregades sota demanda (code splitting).
const ReaderStudioPage = lazy(() => import("./pages/ReaderStudioPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

const TITLES: Record<Route["name"], StringKey> = {
  home: "home.title",
  studio: "studio.title",
  history: "history.title",
  settings: "settings.title",
};

function PageFallback() {
  return <div className="page-skeleton" aria-hidden="true" />;
}

function renderRoute(route: Route) {
  switch (route.name) {
    case "studio":
      return <ReaderStudioPage id={route.id} />;
    case "history":
      return <HistoryPage />;
    case "settings":
      return <SettingsPage />;
    default:
      return <HomePage />;
  }
}

function Shell() {
  const { t } = useAppPrefs();
  const { motionEnabled, announce } = useAccessibility();
  const [route] = useHashRoute();
  const history = useHistory();
  const routeKey = route.name === "studio" ? `studio:${route.id ?? ""}` : route.name;
  const prevKey = useRef(routeKey);

  // Canvi de pantalla: títol del document, focus al títol de la pàgina i anunci (aria-live + veu).
  useEffect(() => {
    const title = t(TITLES[route.name]);
    document.title = `${title} · DotScan`;
    if (prevKey.current === routeKey) return; // primera càrrega (i doble muntatge de StrictMode)
    prevKey.current = routeKey;
    // Si l'estudi llegirà el text automàticament, no es diu el nom de la pantalla per veu.
    const autoRead = route.name === "studio" && session.peekPendingAutoRead() !== null;
    announce(t("screen.announce", { title }), { speak: autoRead ? false : "auto" });
    // Esperem que la pàgina nova estigui muntada (càrrega diferida + transició de sortida).
    let tries = 0;
    const focusTitle = () => {
      const h = document.querySelector<HTMLElement>(`[data-route="${CSS.escape(routeKey)}"] #page-title`);
      if (h) h.focus({ preventScroll: true });
      else if (tries++ < 120) requestAnimationFrame(focusTitle);
    };
    requestAnimationFrame(focusTitle);
    window.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const page = (
    <div data-route={routeKey}>
      <Suspense fallback={<PageFallback />}>{renderRoute(route)}</Suspense>
    </div>
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main" onClick={(e) => {
        e.preventDefault();
        document.getElementById("main")?.focus();
      }}>
        {t("skip")}
      </a>
      <TopBar />
      <NavBar route={route} lastScanId={history[0]?.id ?? null} />
      <main id="main" tabIndex={-1} className="main">
        {motionEnabled ? (
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={routeKey}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {page}
            </m.div>
          </AnimatePresence>
        ) : (
          <div key={routeKey}>{page}</div>
        )}
      </main>
    </div>
  );
}

function MotionRoot({ children }: { children: React.ReactNode }) {
  const { motionEnabled } = useAccessibility();
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion={motionEnabled ? "never" : "always"} transition={motionEnabled ? undefined : { duration: 0 }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

export default function App() {
  return (
    <AppPrefsProvider>
      <AccessibilityProvider>
        <MotionRoot>
          <Shell />
        </MotionRoot>
      </AccessibilityProvider>
    </AppPrefsProvider>
  );
}
