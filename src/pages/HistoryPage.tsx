import { AnimatePresence, m } from "framer-motion";
import { BookOpenText, Pause, Play, Search, Trash2 } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { Button, confidenceLevel, Segmented } from "../components/controls";
import { ScanSummary } from "../components/ScanListItem";
import { useAccessibility } from "../context/AccessibilityContext";
import { useAppPrefs } from "../context/AppPrefsContext";
import { useHistory } from "../hooks/useHistory";
import { useSpeech } from "../hooks/useSpeech";
import { LANG_NAMES } from "../i18n/strings";
import { historyService } from "../services/historyService";
import type { Lang, ScanDocument } from "../types";

type LangFilter = Lang | "all";
type ConfFilter = "all" | "high" | "medium" | "low";
type Sort = "newest" | "oldest";

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function Stats({ docs }: { docs: ScanDocument[] }) {
  const { t } = useAppPrefs();
  const stats = useMemo(() => {
    const words = docs.reduce((n, d) => n + d.lines.reduce((k, l) => k + l.words.length, 0), 0);
    const confs = docs.map((d) => d.confidence).filter((c): c is number => c !== null);
    const avg = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : null;
    const byLang = (["ca", "es", "en"] as Lang[]).map((l) => ({ lang: l, n: docs.filter((d) => d.lang === l).length }));
    return { words, avg, byLang, max: Math.max(1, ...byLang.map((b) => b.n)) };
  }, [docs]);

  return (
    <section className="card stats" aria-labelledby="stats-h">
      <h2 id="stats-h">{t("history.stats")}</h2>
      <dl className="stat-grid">
        <div className="stat">
          <dt>{t("history.statTotal")}</dt>
          <dd>{docs.length}</dd>
        </div>
        <div className="stat">
          <dt>{t("history.statWords")}</dt>
          <dd>{stats.words}</dd>
        </div>
        <div className="stat">
          <dt>{t("history.statAvg")}</dt>
          <dd>{stats.avg === null ? "—" : `${Math.round(stats.avg * 100)}%`}</dd>
        </div>
      </dl>
      <h3 className="stat-sub">{t("history.byLang")}</h3>
      <ul className="lang-bars">
        {stats.byLang.map((b) => (
          <li key={b.lang}>
            <span className="lang-bar-label" lang={b.lang}>
              {LANG_NAMES[b.lang]}
            </span>
            <span className="lang-bar-track" aria-hidden="true">
              <span className="lang-bar-fill" style={{ transform: `scaleX(${b.n / stats.max})` }} />
            </span>
            <span className="lang-bar-value">{b.n}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HistoryPage() {
  const { t } = useAppPrefs();
  const { motionEnabled, announce } = useAccessibility();
  const docs = useHistory();
  const speech = useSpeech();
  const [query, setQuery] = useState("");
  const [langF, setLangF] = useState<LangFilter>("all");
  const [confF, setConfF] = useState<ConfFilter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => {
    const q = norm(deferredQuery.trim());
    const list = docs.filter(
      (d) =>
        (langF === "all" || d.lang === langF) &&
        (confF === "all" || confidenceLevel(d.confidence) === confF) &&
        (!q || norm(`${d.title} ${d.text}`).includes(q)),
    );
    return sort === "newest" ? list : [...list].reverse();
  }, [docs, deferredQuery, langF, confF, sort]);

  const remove = (doc: ScanDocument) => {
    if (confirmId !== doc.id) {
      setConfirmId(doc.id);
      return;
    }
    if (speech.state.trackId === doc.id) speech.stop();
    historyService.remove(doc.id);
    setConfirmId(null);
    announce(t("studio.deleted"));
  };

  return (
    <div className="page history">
      <h1 id="page-title" tabIndex={-1}>
        {t("history.title")}
      </h1>

      {docs.length > 0 && <Stats docs={docs} />}

      <section className="card filters" aria-label={t("history.search")}>
        <div className="field search-field">
          <label htmlFor="history-q" className="field-label">
            {t("history.search")}
          </label>
          <span className="search-input">
            <Search aria-hidden="true" className="icon" />
            <input id="history-q" type="search" value={query} placeholder={t("history.searchPh")} onChange={(e) => setQuery(e.target.value)} />
          </span>
        </div>
        <Segmented<LangFilter>
          label={t("history.filterLang")}
          value={langF}
          onChange={setLangF}
          options={[{ value: "all", label: t("history.all") }, ...(["ca", "es", "en"] as Lang[]).map((l) => ({ value: l as LangFilter, label: LANG_NAMES[l], lang: l }))]}
        />
        <Segmented<ConfFilter>
          label={t("history.filterConf")}
          value={confF}
          onChange={setConfF}
          options={[
            { value: "all", label: t("history.all") },
            { value: "high", label: t("conf.high") },
            { value: "medium", label: t("conf.medium") },
            { value: "low", label: t("conf.low") },
          ]}
        />
        <Segmented<Sort>
          label={t("history.sort")}
          value={sort}
          onChange={setSort}
          options={[
            { value: "newest", label: t("history.newest") },
            { value: "oldest", label: t("history.oldest") },
          ]}
        />
      </section>

      <p className="results-count" role="status" aria-live="polite">
        {t("history.results", { count: results.length })}
      </p>

      {results.length === 0 ? (
        <p className="card muted">{docs.length ? t("history.empty") : t("history.none")}</p>
      ) : (
        <ul className="history-list">
          <AnimatePresence initial={false}>
            {results.map((doc, i) => {
              const playing = speech.state.trackId === doc.id && speech.state.status !== "idle";
              return (
                <m.li
                  key={doc.id}
                  className="card history-item"
                  layout={motionEnabled ? "position" : false}
                  initial={motionEnabled ? { opacity: 0, y: 10 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={motionEnabled ? { opacity: 0, x: -24 } : undefined}
                  transition={{ delay: Math.min(i, 8) * 0.04 }}
                >
                  <ScanSummary doc={doc} headingLevel={2} />
                  <p className="history-excerpt" lang={doc.lang}>
                    {doc.text.replace(/\n/g, " · ")}
                  </p>
                  <div className="history-actions">
                    <a className="btn btn-primary btn-md" href={`#/scan/${encodeURIComponent(doc.id)}`} aria-label={`${t("history.open")}: ${doc.title}`}>
                      <BookOpenText aria-hidden="true" className="icon" /> {t("history.open")}
                    </a>
                    <Button
                      onClick={() => (playing ? speech.stop() : speech.read(doc.text, doc.id, doc.lang))}
                      aria-label={`${playing ? t("history.stop") : t("history.play")}: ${doc.title}`}
                      disabled={!speech.supported}
                    >
                      {playing ? <Pause aria-hidden="true" className="icon" /> : <Play aria-hidden="true" className="icon" />}
                      {playing ? t("history.stop") : t("history.play")}
                    </Button>
                    <Button variant="danger" onClick={() => remove(doc)} aria-label={`${confirmId === doc.id ? t("history.confirmDelete") : t("history.delete")}: ${doc.title}`}>
                      <Trash2 aria-hidden="true" className="icon" />
                      {confirmId === doc.id ? t("history.confirmDelete") : t("history.delete")}
                    </Button>
                  </div>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
