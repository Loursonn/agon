import type { Appointment } from "@/api/appointments";
import { GATE_REOPEN_MS } from "@/lib/notificationsGate";

/**
 * Fenêtre de rendez-vous ouverte, partagée par toute l'app : une carte, une
 * notification ou l'accueil l'ouvrent, un seul endroit l'affiche.
 *
 * « Plus tard » met une proposition de côté jusqu'à la prochaine ouverture de
 * l'app (même règle que « Active tes notifications »).
 */
export interface AppointmentWindow {
  /** Rendez-vous ouvert à la main. */
  openId: string | null;
  /** Coach : proposer un rendez-vous à cet athlète. */
  propose: { athleteId: string; athleteName: string } | null;
  /** Coach : régler le point hebdo de cet athlète. */
  weekly: { athleteId: string; athleteName: string } | null;
  later: ReadonlySet<string>;
}

let state: AppointmentWindow = { openId: null, propose: null, weekly: null, later: new Set() };
let hiddenSince: number | null = null;
const listeners = new Set<() => void>();
const set = (next: Partial<AppointmentWindow>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };

export const appointmentWindow = (): AppointmentWindow => state;
export function subscribeAppointmentWindow(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const openAppointment = (id: Appointment["id"]): void => set({ openId: id, propose: null, weekly: null });
export const openProposal = (athleteId: string, athleteName: string): void => set({ openId: null, propose: { athleteId, athleteName }, weekly: null });
export const openWeekly = (athleteId: string, athleteName: string): void => set({ openId: null, propose: null, weekly: { athleteId, athleteName } });
export const closeAppointmentWindow = (): void => set({ openId: null, propose: null, weekly: null });
export const postponeAppointment = (id: string): void => set({ openId: null, later: new Set([...state.later, id]) });

/** À appeler quand l'app passe en arrière-plan ou revient. */
export function appointmentVisibility(hidden: boolean, now = Date.now()): void {
  if (hidden) { hiddenSince = now; return; }
  if (hiddenSince !== null && now - hiddenSince >= GATE_REOPEN_MS && state.later.size > 0) set({ later: new Set() });
  hiddenSince = null;
}
