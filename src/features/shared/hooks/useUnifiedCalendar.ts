import type { BiometryLevel } from "@/features/shared/types/measurements";
import { moveErrorMessage } from "@/lib/moveErrorMessage";
/**
 * useUnifiedCalendar — single source of truth for all calendar data.
 *
 * Replaces useCalendarEvents (month-scoped) and the inner queries of
 * useWeekSchedule (week-scoped). All mutations invalidate the same
 * partial key ["cal", athleteId] so every active range refetches automatically.
 *
 * Views manage their own date-range; the read is `getCalendarEvents`
 * (src/api/planning.ts).
 */

import { useSyncExternalStore } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  invalidateWorkouts, moveWorkoutByCoach, planWorkout, removeWorkout, skipOccurrence, skipWorkout,
} from "@/api/workouts";
import {
  getCalendarEvents, planningKeys, type UCEventType, type UnifiedCalendarEvent,
} from "@/api/planning";
import { createTestSession, deleteTestSession, rescheduleTestSession } from "@/api/tests";
import { deleteEnergyAssignment, invalidateEnergy } from "@/api/energy";
import { invalidateTests } from "@/api/tests";
import { toast } from "sonner";
import { syncDocAssignmentsFromEnergy } from "./fiches/syncDocAssignments";

// ── Types ─────────────────────────────────────────────────────────────────────

export type { UCEventType, UnifiedCalendarEvent };

// ── Query key helpers ─────────────────────────────────────────────────────────

/** Partial key — used by mutations to invalidate ALL ranges for an athlete. */
export const calBaseKey = (athleteId: string) => planningKeys.calendarAll(athleteId);

/** Full key for a specific range query. */
export const calRangeKey = (athleteId: string, start: string, end: string) =>
  planningKeys.calendar(athleteId, start, end);

// ── Main hook ─────────────────────────────────────────────────────────────────

export interface UseUnifiedCalendarOptions {
  staleTime?: number;
}

export function useUnifiedCalendar(
  athleteId: string,
  range: { start: string; end: string },
  options: UseUnifiedCalendarOptions = {},
) {
  const { staleTime = 30_000 } = options;
  const { start, end } = range;

  return useQuery({
    queryKey: calRangeKey(athleteId, start, end),
    enabled: !!athleteId && !!start && !!end,
    staleTime,
    queryFn: () => getCalendarEvents(athleteId, start, end),
  });
}

// ── Mutations ─────────────────────────────────────────────────────────────────

export function useAssignWorkout() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sessionId,
      sessionName,
      athleteId,
      coachId,
      date,
      weekNumber,
    }: {
      sessionId: string;
      sessionName: string;
      athleteId: string;
      coachId: string;
      date: string;
      weekNumber?: number;
    }) => {
      await planWorkout({ athleteId, coachId, sessionId, sessionName, date, weekNumber });
    },
    onSuccess: (_data, vars) => {
      void invalidateWorkouts(qc, { athleteId: vars.athleteId });
      toast.success("Séance ajoutée");
    },
    onError: () => toast.error("Erreur lors de l'ajout"),
  });
}

export function useCreateTestSession() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      athleteId,
      coachId,
      title,
      type,
      date,
      biometryLevels,
    }: {
      athleteId: string;
      coachId: string;
      title: string;
      type: string;
      date: string;
      biometryLevels?: BiometryLevel[];
    }) => {
      await createTestSession({ athleteId, coachId, title, type, date, biometryLevels });
    },
    onSuccess: (_data, vars) => {
      void invalidateTests(qc, vars.athleteId);
      toast.success("Test créé");
    },
    onError: () => toast.error("Erreur lors de la création"),
  });
}

export function useRescheduleTestSession() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, date, athleteId }: { id: string; date: string; athleteId: string }) => {
      await rescheduleTestSession(id, date);
      return athleteId;
    },
    onSuccess: (_data, vars) => {
      void invalidateTests(qc, vars.athleteId);
      toast.success("Test déplacé");
    },
    onError: () => toast.error("Erreur lors du déplacement"),
  });
}

export interface DeleteCalendarEventVars {
  id: string;
  type: UCEventType;
  athleteId: string;
  coachId?: string;
  sessionId?: string;
  sessionName?: string;
  date?: string;
  status?: string;
}

async function performCalendarDelete({
  id, type, athleteId, coachId, sessionId, sessionName, date, status,
}: DeleteCalendarEventVars) {
  if (type === "competition" || type === "free_activity") return;

  // Energy session assignment: hard delete
  if (type === "energy") {
    await deleteEnergyAssignment(id);
    void syncDocAssignmentsFromEnergy(athleteId);
    return;
  }

  // Projected block-plan workout
  if (type === "workout" && id.startsWith("block-") && sessionId && date) {
    // Past or future: a skipped log suppresses this single occurrence of the
    // recurring session (same mechanism as moving it to another day)
    await skipOccurrence({ athleteId, coachId: coachId ?? null, sessionId, sessionName: sessionName ?? "Séance", date });
    return;
  }

  if (type === "workout") {
    if (status === "completed") {
      // Séance validée : suppression explicite (confirmée) par le coach,
      // pour pouvoir retirer les doublons.
      await removeWorkout(id, { allowCompleted: true });
    } else {
      // Past or future real log: mark skipped. A hard delete would let the
      // recurring projection reappear on the same day.
      await skipWorkout(id);
    }
    return;
  }

  await deleteTestSession(id);
}

/** Délai pendant lequel « Annuler » reste possible : rien n'est écrit avant. */
export const DELETE_UNDO_MS = 6000;

const pendingDeletes = new Map<string, () => void>();
let pendingIds: ReadonlySet<string> = new Set();
const pendingListeners = new Set<() => void>();
function setPendingId(id: string, on: boolean) {
  const next = new Set(pendingIds);
  if (on) next.add(id); else next.delete(id);
  pendingIds = next;
  pendingListeners.forEach((l) => l());
}

/** Ids des séances supprimées dont « Annuler » est encore possible (à masquer). */
export function usePendingDeleteIds(): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => { pendingListeners.add(l); return () => pendingListeners.delete(l); },
    () => pendingIds,
  );
}

/** Écrit tout de suite les suppressions en attente (fermeture de l'onglet). */
function flushPendingDeletes() {
  for (const commit of [...pendingDeletes.values()]) commit();
}
if (typeof window !== "undefined") window.addEventListener("pagehide", flushPendingDeletes);

/**
 * Supprime une séance du calendrier avec « Annuler » : la séance disparaît
 * tout de suite de l'écran, la suppression n'est écrite qu'après
 * DELETE_UNDO_MS. « Annuler » la fait revenir sans rien avoir touché en base.
 */
export function useDeleteCalendarEvent() {
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: performCalendarDelete,
    onSuccess: (_data, vars) => {
      // Calendrier + tout ce qui lit les séances (et les séances énergie, les tests).
      void invalidateWorkouts(qc, { athleteId: vars.athleteId });
      if (vars.type === "test") void invalidateTests(qc, vars.athleteId);
      if (vars.type === "energy") void invalidateEnergy(qc, vars.athleteId);
    },
    onError: (_e, vars) => {
      toast.error("Erreur lors de la suppression");
      void qc.invalidateQueries({ queryKey: calBaseKey(vars.athleteId) });
    },
  });
  const { mutate: commitDelete } = del;

  /** `opts.onSuccess` est appelé dès que la séance disparaît de l'écran (ex. fermer une feuille). */
  const mutate = (vars: DeleteCalendarEventVars, opts?: { onSuccess?: () => void }) => {
    if (vars.type === "competition" || vars.type === "free_activity") return;
    const key = `${vars.type}:${vars.id}:${vars.date ?? ""}`;
    if (pendingDeletes.has(key)) return;
    const base = calBaseKey(vars.athleteId);
    void qc.cancelQueries({ queryKey: base });
    qc.setQueriesData<UnifiedCalendarEvent[]>({ queryKey: base }, (old) =>
      Array.isArray(old) ? old.filter((e) => e.id !== vars.id) : old);

    const commit = () => {
      if (!pendingDeletes.delete(key)) return;
      window.clearTimeout(timer);
      commitDelete(vars, { onSettled: () => setPendingId(vars.id, false) });
    };
    const timer = window.setTimeout(commit, DELETE_UNDO_MS);
    pendingDeletes.set(key, commit);
    setPendingId(vars.id, true);

    opts?.onSuccess?.();
    toast(`« ${vars.sessionName ?? "Séance"} » supprimée`, {
      duration: DELETE_UNDO_MS,
      action: {
        label: "Annuler",
        onClick: () => {
          if (!pendingDeletes.delete(key)) return;
          window.clearTimeout(timer);
          setPendingId(vars.id, false);
          void qc.invalidateQueries({ queryKey: base });
          toast.success("Séance remise");
        },
      },
    });
  };

  return { ...del, mutate };
}

export function useRescheduleWorkout() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      event,
      newDate,
      athleteId,
      coachId,
    }: {
      event: CalEvent;
      newDate: string;
      athleteId: string;
      coachId: string;
    }) => {
      const sessionId   = event.raw?.session_id as string | undefined;
      const sessionName = event.title;
      const isProjected = event.raw?.source === "block_plan";

      if (!sessionId) return;

      // Ancienne date annulée, séance prévue à la nouvelle (refusé si l'une
      // des deux est une séance déjà réalisée).
      await moveWorkoutByCoach({
        athleteId, coachId, sessionId, sessionName,
        fromDate: event.date, toDate: newDate,
        logId: isProjected ? null : event.id,
      });
    },
    onSuccess: (_data, vars) => {
      void invalidateWorkouts(qc, { athleteId: vars.athleteId });
      toast.success("Séance déplacée");
    },
    onError: (err, vars) => toast.error(moveErrorMessage(err, vars.event.title)),
  });
}

// ── Compat adapter: map UnifiedCalendarEvent → CalEvent ──────────────────────
// Allows gradual migration of components still typed against CalEvent.

export interface CalEvent {
  id: string;
  title: string;
  date: string;
  type: UCEventType;
  status?: string;
  rpe?: number | null;
  sessionKind?: string;
  energySessionId?: string;
  partial?: boolean;
  sport?: string;
  sportEmoji?: string;
  duration?: number;
  intensity?: number;
  dateEnd?: string;
  rescheduledByAthlete?: boolean;
  coachAlert?: boolean;
  originalScheduledDate?: string;
  raw: Record<string, unknown>;
}

export function toCalEvent(e: UnifiedCalendarEvent): CalEvent {
  return {
    id:              e.id,
    title:           e.title,
    date:            e.date,
    type:            e.type,
    status:          e.status,
    rpe:             e.rpe,
    sessionKind:     e.sessionKind,
    energySessionId: e.energySessionId,
    partial:         e.partial,
    sport:           e.sport,
    sportEmoji:      e.sportEmoji,
    duration:        e.duration,
    intensity:       e.intensity,
    dateEnd:         e.dateEnd,
    rescheduledByAthlete:  e.rescheduledByAthlete,
    coachAlert:            e.coachAlert,
    originalScheduledDate: e.originalScheduledDate,
    raw:             e.raw,
  };
}
