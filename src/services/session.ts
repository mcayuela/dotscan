/** Estat efímer entre pantalles (no es desa): quin escaneig s'ha de llegir en obrir l'estudi. */
let pendingAutoRead: string | null = null;

export const session = {
  setPendingAutoRead(id: string | null) {
    pendingAutoRead = id;
  },
  peekPendingAutoRead(): string | null {
    return pendingAutoRead;
  },
  consumePendingAutoRead(id: string): boolean {
    if (pendingAutoRead !== id) return false;
    pendingAutoRead = null;
    return true;
  },
};
