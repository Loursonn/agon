/**
 * Statut affiché d'une séance — une seule règle pour toute l'app
 * (Programme athlète, accueil, Retours, Planning, staff), celle de
 * `@shared/domain/sessionState` :
 *  - « Faite » / « Faite en partie » : validée ou RPE noté (moins de 80 % des
 *    séries ou blocs prévus = en partie) ;
 *  - « À confirmer » : commencée jamais validée, ou endurance vue par la montre seule ;
 *  - « Manquée » : jour passé, aucun signe ;
 *  - « Annulée » par l'athlète, « Retirée » par le coach, « Déplacée » (ancienne place) ;
 *  - « À faire » : aujourd'hui ou à venir ;
 *  - « Passée »   : neutre, pour qui ne peut pas voir la montre (staff sans
 *                   le droit « séances »).
 *
 * Ne modifie rien en base : c'est un calcul d'affichage.
 */
import { localIsoDay, toIsoDay } from "@shared/domain/dates";
import {
  blockUnits, CANCEL_REASON_LABEL, setUnits, sessionVerdict,
  type CancelReason, type SessionFacts, type SessionKind,
} from "@shared/domain/sessionState";

export type SessionDisplayStatus =
  | "todo" | "done" | "partial" | "to_confirm" | "missed" | "cancelled" | "removed" | "moved" | "unknown";

/** Une ligne de séance (ou d'événement) : seuls `status` et `date` sont nécessaires. */
export interface SessionStatusInput {
  kind?: SessionKind;
  status?: string | null;
  /** Jour de la séance, "YYYY-MM-DD" ou "YYYYMMDD". */
  date?: string | null;
  completed?: boolean | null;
  /** Des blocs sont cochés. */
  partial?: boolean | null;
  watch_run?: unknown | null;
  /** Le lecteur ne voit pas les rattachements montre : jamais « Manquée ». */
  watchHidden?: boolean;
  rpe_score?: number | string | null;
  validation_source?: string | null;
  cancel_kind?: string | null;
  cancel_reason?: string | null;
  moved_to?: string | null;
  original_scheduled_date?: string | null;
  sets_done?: number | null;
  sets_total?: number | null;
  has_entries?: boolean | null;
  athlete_modifications?: unknown;
  block_logs?: unknown;
  energy_sessions?: unknown;
}

/** État de carte planning (src/lib/planningCard.ts) qui signale une sortie de montre rattachée. */
export function isWatchLinkedState(state: string | null | undefined): boolean {
  return state === "done" || state === "toConfirm";
}

/** Statuts d'une séance annulée ou décalée (l'ancienne place reste en `skipped`). */
export const CANCELLED_STATUSES: ReadonlySet<string> = new Set(["skipped", "cancelled"]);
export const isCancelledStatus = (status: string | null | undefined): boolean => !!status && CANCELLED_STATUSES.has(status);

export const isDoneStatus = (s: SessionDisplayStatus): boolean => s === "done" || s === "partial";
/** Jour passé, pas faite : « Manquée » ou « À confirmer ». */
export const isUnansweredStatus = (s: SessionDisplayStatus): boolean => s === "missed" || s === "to_confirm";
/** La séance n'est plus à cette place : annulée, retirée ou déplacée. */
export const isOutStatus = (s: SessionDisplayStatus): boolean => s === "cancelled" || s === "removed" || s === "moved";

function unitsOf(s: SessionStatusInput, kind: SessionKind): { done: number; total: number; started: boolean } {
  if (kind === "energy") {
    const intervals = (s.energy_sessions as { intervals?: unknown } | null | undefined)?.intervals;
    const u = blockUnits(s.block_logs, intervals);
    return { ...u, started: u.done > 0 || s.partial === true };
  }
  if (s.sets_total != null) return { done: s.sets_done ?? 0, total: s.sets_total, started: s.has_entries === true };
  const u = setUnits(s.athlete_modifications);
  return { ...u, started: u.started || s.partial === true };
}

export function sessionDisplayStatus(s: SessionStatusInput, today: string = localIsoDay()): SessionDisplayStatus {
  const kind: SessionKind = s.kind ?? (s.block_logs !== undefined || s.energy_sessions !== undefined ? "energy" : "workout");
  const t = toIsoDay(today) ?? today;
  const day = (s.date ? toIsoDay(s.date) : null) ?? t;
  const u = unitsOf(s, kind);
  // Appelant sans cette information (undefined) : on garde « Annulée ».
  const cancelKind = s.cancel_kind === undefined ? "athlete" : s.cancel_kind;
  const facts: SessionFacts = {
    kind,
    date: day,
    status: s.completed ? "completed" : s.status ?? null,
    rpe: s.rpe_score == null || s.rpe_score === "" ? null : Number(s.rpe_score),
    validation: s.validation_source === "rpe" || s.validation_source === "auto" || s.validation_source === "review"
      ? s.validation_source : null,
    cancelKind: cancelKind === "athlete" || cancelKind === "coach" ? cancelKind : null,
    cancelReason: null,
    movedTo: s.moved_to ? toIsoDay(s.moved_to) : null,
    originalDate: null,
    addedByAthlete: false,
    unitsDone: u.done,
    unitsTotal: u.total,
    started: u.started,
    watch: s.watch_run != null,
  };
  const { state } = sessionVerdict(facts, { today: t });
  if (state === "removed") return facts.movedTo ? "moved" : "removed";
  // Base pas encore entretenue : « missed » posé par le serveur sur un jour non passé.
  if (state === "todo" && s.status === "missed") return "missed";
  if (s.watchHidden && kind !== "workout" && (state === "missed" || state === "to_confirm")) return "unknown";
  return state;
}

export const SESSION_STATUS_LABEL: Record<SessionDisplayStatus, string> = {
  todo: "À faire",
  done: "Faite",
  partial: "Faite en partie",
  to_confirm: "À confirmer",
  missed: "Manquée",
  cancelled: "Annulée",
  removed: "Retirée",
  moved: "Déplacée",
  unknown: "Passée",
};

/** Libellé complet : « Annulée · Maladie » quand l'athlète a donné une raison. */
export function sessionStatusText(status: SessionDisplayStatus, reason?: string | null): string {
  const why = status === "cancelled" && reason ? CANCEL_REASON_LABEL[reason as CancelReason] : undefined;
  return why ? `${SESSION_STATUS_LABEL[status]} · ${why}` : SESSION_STATUS_LABEL[status];
}

/** Un événement de planning (`raw` = la ligne en base) → l'entrée du statut. */
export function eventStatusInput(event: {
  type: string;
  status?: string | null;
  date: string;
  partial?: boolean | null;
  raw?: Record<string, unknown>;
}): SessionStatusInput {
  return {
    ...(event.raw as SessionStatusInput | undefined),
    kind: event.type as SessionKind,
    status: event.status,
    date: event.date,
    partial: !!event.partial,
  };
}
