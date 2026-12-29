import type { PushAvailability, PushPlatform } from "./push";

/**
 * Fenêtre « Active tes notifications » (décisions d'Hugo, 2026-12-24) : quand
 * l'afficher, et quelle étape montrer. Elle revient à chaque ouverture de l'app
 * tant que cet appareil n'est pas activé ; « Plus tard » la ferme jusqu'à la
 * prochaine ouverture.
 */

export type GateView = "ios-guide" | "android-guide" | "activate" | "denied" | "needs-update";

export interface GateInput {
  availability: PushAvailability;
  permission: NotificationPermission | null;
  /** État de cet appareil (usePushNotifications). */
  device: "checking" | "on" | "off" | "needs-update" | "no-worker";
  standalone: boolean;
  platform: PushPlatform;
  /** Plateformes déjà activées par l'utilisateur ; null tant qu'on ne sait pas. */
  registered: string[] | null;
  /** Demandée depuis les réglages : les appareils déjà activés ne la cachent pas. */
  forced?: boolean;
}

export function gateView(i: GateInput): GateView | null {
  if (i.availability === "unsupported" || i.availability === "not-configured") return null;
  if (i.device === "on") return null;

  // App ouverte depuis l'écran d'accueil : c'est cet appareil qui compte. Dans un
  // onglet, rien à demander si le téléphone est déjà activé (l'app installée a son
  // propre abonnement) ; sur ordinateur, si un appareil quelconque l'est.
  if (!i.standalone && !i.forced) {
    if (i.registered === null) return null;
    const covered = i.platform === "ios" || i.platform === "android"
      ? i.registered.includes(i.platform)
      : i.registered.length > 0;
    if (covered) return null;
  }

  if (i.availability === "ios-install") return "ios-guide";
  if (i.availability === "denied") return "denied";
  if (i.device === "needs-update") return "needs-update";
  // Autorisation jamais demandée : inutile d'attendre le service worker.
  const ready = i.permission === "default" || i.device === "off";
  if (!ready) return null;
  return i.platform === "android" && !i.standalone ? "android-guide" : "activate";
}

/** Retour au premier plan après ce délai = nouvelle ouverture. */
export const GATE_REOPEN_MS = 30 * 60 * 1000;

export interface GateSession { dismissed: boolean; forced: boolean }

let session: GateSession = { dismissed: false, forced: false };
let hiddenSince: number | null = null;
const listeners = new Set<() => void>();
const set = (next: GateSession) => { session = next; listeners.forEach((l) => l()); };

export const gateSession = (): GateSession => session;
export function subscribeGate(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** « Plus tard » : partagé entre l'espace athlète et l'espace coach. */
export const dismissGate = (): void => set({ dismissed: true, forced: false });
/** « Voir le guide en images », depuis les réglages. */
export const openGate = (): void => set({ dismissed: false, forced: true });

/** À appeler quand l'app passe en arrière-plan ou revient. */
export function gateVisibility(hidden: boolean, now = Date.now()): void {
  if (hidden) { hiddenSince = now; return; }
  if (hiddenSince !== null && now - hiddenSince >= GATE_REOPEN_MS && session.dismissed) set({ dismissed: false, forced: false });
  hiddenSince = null;
}
