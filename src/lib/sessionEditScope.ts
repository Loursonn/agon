/**
 * Modifier une séance depuis le Planning : « cette séance uniquement » ou
 * « cette séance et les suivantes » (décision Hugo 2026-12-07).
 *
 * Calculs purs ; les écritures sont dans `useApplySessionEdit`.
 *
 * - Muscu, « et les suivantes » : le modèle du programme change. Les séances
 *   d'avant la date gardent leur version : chacune reçoit une copie figée de
 *   l'ancienne version pour sa semaine (`coachOverride` marqué `frozen`).
 * - Énergie / spécifique (HYROX), « et les suivantes » : cet athlète seulement.
 *   Une copie propre à l'athlète remplace la séance à cette date et aux dates
 *   suivantes encore à faire ; la séance de la banque ne bouge pas.
 */
import type { Bloc } from "@/features/coach/components/programmation/types";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { defaultExerciceParams } from "@/features/coach/components/programmation/types";
import { flattenFichesToWeek } from "@/features/shared/types/fiches";
import type { FicheAttachment } from "@/features/shared/types/fiches";
import { resolveExerciceParams, resolveVideoRequest } from "@/lib/sessionOccurrence";
import { criterionField, type CriterionField } from "@shared/domain/sessionEntry";

export type EditScope = "one" | "following";

/** Copie des blocs, paramètres par semaine ramenés à ceux de la semaine `week`. */
export function flattenBlocsToWeek(blocs: Bloc[], week: number): Bloc[] {
  return (structuredClone(blocs) as Bloc[]).map((b) => ({
    ...b,
    ...(b.fiches ? { fiches: flattenFichesToWeek(b.fiches, week) } : {}),
    exercices: b.exercices.map((ex) => ({
      ...ex,
      multi_semaine: false,
      params: resolveExerciceParams(ex.params, week) ?? defaultExerciceParams(),
      // Demande de retour vidéo de ce jour, figée
      video_request: (() => {
        const v = resolveVideoRequest(ex, week);
        return v ? { "1": v } : undefined;
      })(),
    })),
  }));
}

/** Version d'un jour : blocs et fiches de la séance pour la semaine `week`. */
export function dayVersion(
  session: { blocs: Bloc[]; fiches?: FicheAttachment[]; success_criterion?: CriterionField },
  week: number,
): { blocs: Bloc[]; fiches?: FicheAttachment[]; success_criterion?: string } {
  const fiches = flattenFichesToWeek(session.fiches, week);
  const criterion = criterionField(session.success_criterion, week);
  return {
    blocs: flattenBlocsToWeek(session.blocs, week),
    ...(fiches?.length ? { fiches } : {}),
    ...(criterion ? { success_criterion: criterion } : {}),
  };
}

export interface SessionLogLite {
  id: string;
  scheduled_date: string;
  /** Le jour a déjà sa propre version (adaptation du coach ou version figée). */
  hasOverride: boolean;
}

/**
 * Séances d'avant `date` à figer avant de changer le modèle : celles qui
 * suivent encore le modèle. Une séance déjà adaptée garde son adaptation.
 */
export function logsToFreeze(logs: SessionLogLite[], date: string): SessionLogLite[] {
  return logs.filter((l) => l.scheduled_date < date && !l.hasOverride);
}

export interface EnergyAssignmentLite {
  id: string;
  athlete_id: string;
  scheduled_date: string;
  /** Réalisée, commencée ou notée : son prévu ne change pas. */
  touched: boolean;
}

export interface EnergyEditPlan {
  /** La séance n'est utilisée que par les dates visées : on la modifie telle quelle. */
  inPlace: boolean;
  /** Séances à rattacher à la copie (vide si `inPlace`). */
  repoint: string[];
}

/**
 * Où écrire une séance d'énergie modifiée.
 * `assignments` : toutes les séances programmées (visibles) qui utilisent la
 * séance d'origine, tous athlètes confondus.
 */
export function energyEditPlan(p: {
  session: { athlete_id?: string | null };
  athleteId: string;
  targetId: string;
  date: string;
  scope: EditScope;
  assignments: EnergyAssignmentLite[];
}): EnergyEditPlan {
  const targets = p.scope === "one"
    ? [p.targetId]
    : p.assignments
        .filter((a) => a.athlete_id === p.athleteId
          && (a.id === p.targetId || (a.scheduled_date >= p.date && !a.touched)))
        .map((a) => a.id);
  if (!targets.includes(p.targetId)) targets.unshift(p.targetId);
  const set = new Set(targets);
  // Séance propre à l'athlète, utilisée seulement par les dates visées : pas de copie.
  const inPlace = p.session.athlete_id === p.athleteId && p.assignments.every((a) => set.has(a.id));
  return { inPlace, repoint: inPlace ? [] : targets };
}

// ── Planning : qui s'ouvre en aperçu, qui se modifie ────────────────────────

/** Séances qui s'ouvrent dans l'aperçu centré. */
export const opensInPreview = (e: CalEvent) => e.type === "workout" || e.type === "energy";

/** Modifiable depuis le Planning : séance à venir, ni faite, ni commencée, ni notée. */
export function isEditableFromPlanning(e: CalEvent): boolean {
  if (e.status === "completed" || e.status === "in_progress" || e.partial) return false;
  if (e.type === "workout") return !!e.raw?.session_id;
  if (e.type === "energy") {
    const logs = e.raw?.block_logs as Record<string, { done?: boolean }> | null | undefined;
    const started = !!logs && Object.values(logs).some((b) => b?.done);
    return !!(e.energySessionId ?? e.raw?.energy_session_id) && !started && e.rpe == null;
  }
  return false;
}
