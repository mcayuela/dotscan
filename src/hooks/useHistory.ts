import { useSyncExternalStore } from "react";
import { historyService } from "../services/historyService";
import type { ScanDocument } from "../types";

export function useHistory(): ScanDocument[] {
  return useSyncExternalStore(historyService.subscribe, historyService.list, historyService.list);
}
