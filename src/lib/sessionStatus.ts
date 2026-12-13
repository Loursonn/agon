/**
 * Statut affiché d'une séance — une seule règle pour toute l'app
 * (Programme athlète, accueil, Retours, Planning, staff).
 *
 * Quatre états, toujours le même mot :
 *  - « Faite »    : validée, faite en partie (séance énergie) ou rattachée à une
 *                   sortie de montre (`watch_run`) — même règle que le compteur
 *                   `sessionCompletion` (src/lib/retoursCompletion.ts) ;
 *  - « Annulée »  : passée / annulée (`skipped`, `cancelled`) ;
 *  - « Manquée »  : date passée et pas faite (ou `missed` en base) ;
 *  - « À faire »  : le reste (aujourd'hui ou à venir, commencée comprise) ;
 *  - « Passée »   : neutre, pour qui ne peut pas voir la montre (staff sans
 *                   le droit « séances ») : on ne sait pas si elle est faite.
 *
 * Ne modifie rien en base : c'est un calcul d'affichage.
 */
import { localIsoDay, toIsoDay } from "@shared/domain/dates";

export type SessionDisplayStatus = "todo" | "done" | "missed" | "cancelled" | "unknown";

export interface SessionStatusInput {
  status?: string | null;
  /** Jour de la séance, "YYYY-MM-DD" ou "YYYYMMDD". */
  date?: string | null;
  completed?: boolean | null;
  partial?: boolean | null;
  watch_run?: unknown | null;
  /** Le lecteur ne voit pas les rattachements montre : jamais « Manquée ». */
  watchHidden?: boolean;
}

/** État de carte planning (src/lib/planningCard.ts) qui vaut une séance faite. */
export function isWatchLinkedState(state: string | null | undefined): boolean {
  return state === "done" || state === "toConfirm";
}

/** Statuts d'une séance annulée ou décalée (l'ancienne place reste en `skipped`). */
export const CANCELLED_STATUSES: ReadonlySet<string> = new Set(["skipped", "cancelled"]);
export const isCancelledStatus = (status: string | null | undefined): boolean => !!status && CANCELLED_STATUSES.has(status);

export function sessionDisplayStatus(s: SessionStatusInput, today: string = localIsoDay()): SessionDisplayStatus {
  if (s.status === "completed" || s.completed || s.partial || s.watch_run != null) return "done";
  if (isCancelledStatus(s.status)) return "cancelled";
  const day = s.date ? toIsoDay(s.date) : null;
  const t = toIsoDay(today) ?? today;
  if (s.status === "missed" || (day && day < t)) return s.watchHidden ? "unknown" : "missed";
  return "todo";
}

export const SESSION_STATUS_LABEL: Record<SessionDisplayStatus, string> = {
  todo: "À faire",
  done: "Faite",
  missed: "Manquée",
  cancelled: "Annulée",
  unknown: "Passée",
};
