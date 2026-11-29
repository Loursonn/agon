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
 *  - « À faire »  : le reste (aujourd'hui ou à venir, commencée comprise).
 *
 * Ne modifie rien en base : c'est un calcul d'affichage.
 */
import { localIsoDay, toIsoDay } from "@shared/domain/dates";

export type SessionDisplayStatus = "todo" | "done" | "missed" | "cancelled";

export interface SessionStatusInput {
  status?: string | null;
  /** Jour de la séance, "YYYY-MM-DD" ou "YYYYMMDD". */
  date?: string | null;
  completed?: boolean | null;
  partial?: boolean | null;
  watch_run?: unknown | null;
}

export function sessionDisplayStatus(s: SessionStatusInput, today: string = localIsoDay()): SessionDisplayStatus {
  if (s.status === "completed" || s.completed || s.partial || s.watch_run != null) return "done";
  if (s.status === "skipped" || s.status === "cancelled") return "cancelled";
  if (s.status === "missed") return "missed";
  const day = s.date ? toIsoDay(s.date) : null;
  const t = toIsoDay(today) ?? today;
  if (day && day < t) return "missed";
  return "todo";
}

export const SESSION_STATUS_LABEL: Record<SessionDisplayStatus, string> = {
  todo: "À faire",
  done: "Faite",
  missed: "Manquée",
  cancelled: "Annulée",
};
