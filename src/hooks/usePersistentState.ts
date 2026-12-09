import { useEffect, useState } from "react";

/** Estat que es desa a localStorage (fusionat amb els valors per defecte en llegir-lo). */
export function usePersistentState<T extends object>(key: string, defaults: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...defaults, ...(JSON.parse(raw) as Partial<T>) } : defaults;
    } catch {
      return defaults;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* espai ple o mode privat: l'estat continua en memòria */
    }
  }, [key, value]);
  return [value, setValue];
}
