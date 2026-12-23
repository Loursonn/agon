/**
 * Enregistre une séance modifiée depuis le Planning, selon la portée choisie
 * au moment d'enregistrer (voir `@/lib/sessionEditScope`).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { IsoDay } from "@shared/domain/dates";
import { computeOccurrences } from "@/lib/sessionOccurrence";
import {
  dayVersion, energyEditPlan, logsToFreeze, type EditScope,
} from "@/lib/sessionEditScope";
import {
  invalidateWorkouts, listSessionLogsBefore, listSessionOccurrenceLogs,
  planWorkout, renamePlannedWorkouts, renameWorkoutLog, setCoachOverride,
} from "@/api/workouts";
import {
  createEnergySession, energyTouched, invalidateEnergy, listSessionAssignments,
  updateEnergyAssignment, updateEnergySession,
} from "@/api/energy";
import { programKeys } from "@/api/program";
import type { ProgSession } from "@/features/coach/components/programmation/types";
import { useUpdateProgrammation } from "@/features/coach/components/programmation/hooks/useUpdateProgrammation";
import { syncDocAssignmentsFromProg, syncEnergySessionAthletes } from "@/features/shared/hooks/fiches/syncDocAssignments";
import type { CreateEnergySessionInput, EnergySessionRow } from "@/types/energy";

// ── Muscu ─────────────────────────────────────────────────────────────────────

export interface WorkoutEditInput {
  scope: EditScope;
  date: IsoDay;
  /** Séance réelle (`workout_logs.id`) ; `null` pour une séance projetée du bloc. */
  logId: string | null;
  /** Le jour a déjà sa propre version (adaptation). */
  hadOverride: boolean;
  /** Nom de la séance ce jour-là avant modification. */
  dayName: string;
  /** Semaine du programme de ce jour (occurrence). */
  week: number;
  coachId: string;
  /** Modèle du programme avant modification. */
  original: ProgSession;
  /** Séance modifiée (même id que `original`). */
  draft: ProgSession;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function useApplyWorkoutEdit(athleteId: string) {
  const qc = useQueryClient();
  const update = useUpdateProgrammation(athleteId);

  return useMutation({
    mutationFn: async (p: WorkoutEditInput) => {
      const name = p.draft.name.trim() || p.dayName;
      const contentChanged = !same(
        { blocs: p.draft.blocs, fiches: p.draft.fiches ?? null, criterion: p.draft.success_criterion ?? null },
        { blocs: p.original.blocs, fiches: p.original.fiches ?? null, criterion: p.original.success_criterion ?? null },
      );

      if (p.scope === "one") {
        let logId = p.logId;
        // Séance projetée : on la pose au planning ce jour-là, puis on l'adapte.
        if (!logId) {
          const log = await planWorkout({
            athleteId, coachId: p.coachId, sessionId: p.original.id, sessionName: name, date: p.date, weekNumber: p.week,
          });
          logId = log.id;
        } else if (name !== p.dayName) {
          await renameWorkoutLog(logId, name);
        }
        if (contentChanged || p.hadOverride || !p.logId) {
          await setCoachOverride(logId, dayVersion(p.draft, p.week));
        }
        return logId;
      }

      // « Cette séance et les suivantes »
      if (contentChanged) {
        // 1. Les séances d'avant gardent leur version : copie figée de l'ancienne.
        const before = logsToFreeze(await listSessionLogsBefore(athleteId, p.original.id, p.date), p.date);
        if (before.length > 0) {
          const occ = computeOccurrences(await listSessionOccurrenceLogs(athleteId, [p.original.id], p.date));
          for (const l of before) {
            await setCoachOverride(l.id, { ...dayVersion(p.original, occ.get(l.id) ?? 1), frozen: true });
          }
        }
      }
      // 2. Le modèle du programme.
      const latest = qc.getQueryData<ProgSession[]>(programKeys.sessions(athleteId));
      if (!latest) throw new Error("Programmation non chargée");
      const next = { ...p.draft, name };
      await update.mutateAsync({ base: latest, next: latest.map((s) => (s.id === next.id ? next : s)) });
      // 3. Ce jour suit de nouveau le modèle.
      if (p.logId && p.hadOverride) await setCoachOverride(p.logId, null);
      // 4. Le nom des séances encore prévues à partir de cette date.
      if (name !== p.original.name || name !== p.dayName) {
        await renamePlannedWorkouts({ athleteId, sessionId: p.original.id, name, from: p.date });
      }
      return p.logId;
    },
    onSuccess: (_logId, p) => {
      void invalidateWorkouts(qc, { athleteId });
      void syncDocAssignmentsFromProg(athleteId, undefined, qc);
      toast.success(p.scope === "one" ? "Séance modifiée pour ce jour" : "Séance modifiée pour ce jour et les suivantes");
    },
    onError: () => {
      void invalidateWorkouts(qc, { athleteId });
      toast.error("Modification non enregistrée, réessaie");
    },
  });
}

// ── Énergie / spécifique (HYROX) ──────────────────────────────────────────────

export type EnergySessionPayload = Omit<CreateEnergySessionInput, "athlete_id" | "parent_session_id">;

export interface EnergyEditInput {
  scope: EditScope;
  date: IsoDay;
  /** Séance programmée cliquée (`energy_session_assignments.id`). */
  assignmentId: string;
  /** Séance de la bibliothèque qu'elle utilise aujourd'hui. */
  session: EnergySessionRow;
  payload: EnergySessionPayload;
}

export function useApplyEnergyEdit(athleteId: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (p: EnergyEditInput) => {
      const assignments = await listSessionAssignments(p.session.id);
      const plan = energyEditPlan({
        session: p.session,
        athleteId,
        targetId: p.assignmentId,
        date: p.date,
        scope: p.scope,
        assignments: assignments.map((a) => ({
          id: a.id, athlete_id: a.athlete_id, scheduled_date: a.scheduled_date, touched: energyTouched(a),
        })),
      });
      if (plan.inPlace) {
        const { created_by: _keep, ...patch } = p.payload;
        await updateEnergySession(p.session.id, { ...patch, athlete_id: athleteId });
        return p.session.id;
      }
      // Copie propre à l'athlète ; la séance de la banque ne change pas.
      const copy = await createEnergySession({
        ...p.payload,
        athlete_id: athleteId,
        parent_session_id: p.session.parent_session_id ?? p.session.id,
      });
      for (const id of plan.repoint) {
        await updateEnergyAssignment(id, { energy_session_id: copy.id });
      }
      return copy.id;
    },
    onSuccess: (sessionId, p) => {
      // Tout le cache énergie, séances ouvertes comprises (clé par coach, pas par
      // athlète) : sinon l'éditeur rouvert relit l'ancienne version (sport compris)
      // et le prochain enregistrement la réécrit.
      void invalidateEnergy(qc, null);
      void syncEnergySessionAthletes(sessionId, qc);
      toast.success(p.scope === "one" ? "Séance modifiée pour ce jour" : "Séance modifiée pour ce jour et les suivantes");
    },
    onError: () => {
      void invalidateEnergy(qc, null);
      toast.error("Modification non enregistrée, réessaie");
    },
  });
}
