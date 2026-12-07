/**
 * Vérifie le réseau pour de vrai avant de croire le navigateur.
 *
 * React Query ne connaît que `navigator.onLine` et les événements online /
 * offline. Certains Mac (VPN, adaptateur réseau virtuel, réveil de veille)
 * restent « hors ligne » pour le navigateur alors qu'Internet marche : le
 * coach voyait « Hors ligne : modifications désactivées » en permanence.
 *
 * Ici : dès que l'app se croit hors ligne, on interroge le serveur (Supabase
 * /auth/v1/health). Toute réponse HTTP, même une erreur, prouve que le réseau
 * passe → on repasse en ligne. On réessaie au retour sur l'onglet et toutes
 * les 20 s tant qu'on est hors ligne.
 */

export interface ConnectivityDeps {
  isOnline: () => boolean;
  setOnline: (online: boolean) => void;
  subscribe: (cb: (online: boolean) => void) => () => void;
  /** Résout true si le serveur a répondu (n'importe quel statut HTTP). */
  probe: () => Promise<boolean>;
  onReturn: (cb: () => void) => void;
  setInterval: (cb: () => void, ms: number) => unknown;
}

export const RECHECK_MS = 20_000;

export function startConnectivityCheck(deps: ConnectivityDeps): { check: () => Promise<void> } {
  let running = false;
  const check = async () => {
    if (running || deps.isOnline()) return;
    running = true;
    try {
      if (await deps.probe()) deps.setOnline(true);
    } finally {
      running = false;
    }
  };
  deps.subscribe((online) => { if (!online) void check(); });
  deps.onReturn(() => void check());
  deps.setInterval(() => void check(), RECHECK_MS);
  void check();
  return { check };
}

/** Appel réel : HEAD/GET sans cache, abandonné au bout de 5 s. */
export function makeProbe(baseUrl: string | undefined, fetchImpl: typeof fetch = fetch): () => Promise<boolean> {
  return async () => {
    if (!baseUrl) return false;
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    try {
      await fetchImpl(baseUrl.replace(/\/$/, "") + "/auth/v1/health", { method: "GET", cache: "no-store", signal: ctrl?.signal });
      return true;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}
