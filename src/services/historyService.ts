import type { ScanDocument } from "../types";

const KEY = "dotscan.history.v1";
const MAX_ITEMS = 40;

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: ScanDocument[] | null = null;

function read(): ScanDocument[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(parsed) ? (parsed as ScanDocument[]).filter((d) => d && typeof d.id === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

function isQuotaError(e: unknown): boolean {
  return e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22);
}

/**
 * Desa la llista. Si no hi cap, allibera espai de manera progressiva: primer les imatges
 * grans dels escanejos més antics, després les miniatures, i finalment els més antics.
 */
function write(docs: ScanDocument[]): ScanDocument[] {
  let list = docs.slice(0, MAX_ITEMS);
  for (let attempt = 0; attempt < MAX_ITEMS * 3; attempt++) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return list;
    } catch (e) {
      if (!isQuotaError(e)) throw e;
      const withImage = [...list].reverse().find((d, i) => d.image && i < list.length - 1);
      const withThumb = [...list].reverse().find((d) => d.thumbnail);
      if (withImage) list = list.map((d) => (d === withImage ? { ...d, image: null } : d));
      else if (withThumb && list.length > 1) list = list.map((d) => (d === withThumb ? { ...d, thumbnail: null } : d));
      else if (list.length > 1) list = list.slice(0, -1);
      else list = list.map((d) => ({ ...d, image: null }));
    }
  }
  return list;
}

function commit(next: ScanDocument[]) {
  cache = write(next);
  listeners.forEach((l) => l());
}

// Sincronitza entre pestanyes.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  });
}

export const historyService = {
  list(): ScanDocument[] {
    return read();
  },
  get(id: string): ScanDocument | undefined {
    return read().find((d) => d.id === id);
  },
  save(doc: ScanDocument): ScanDocument {
    commit([doc, ...read().filter((d) => d.id !== doc.id)]);
    return read().find((d) => d.id === doc.id) ?? doc;
  },
  remove(id: string): void {
    commit(read().filter((d) => d.id !== id));
  },
  clear(): void {
    commit([]);
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
