/**
 * Ce qui était prévu le jour de la séance (muscu). Une séance faite ou passée
 * se relit avec son prévu figé (`workout_logs.prescribed`), pas avec le
 * programme d'aujourd'hui. Sans prévu figé (séances d'avant la règle), on garde
 * le programme actuel, comme avant.
 */
import type { Bloc, ProgSession } from "@/features/coach/components/programmation/types";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { readsFrozen, sameContent, workoutCriterion, type PrescribedWorkout } from "@shared/domain/sessionEntry";
import { resolveExerciceParams } from "./sessionOccurrence";

export interface PlanSource {
  blocs: Bloc[];
  /** Occurrence à lire dans `blocs`. */
  occurrence: number;
  frozen: boolean;
  /** Le programme a changé depuis la séance. */
  changed: boolean;
  /** « Séance validée si… » ce jour-là. */
  criterion: string | null;
}

interface LogLike {
  status: string | null;
  scheduled_date: string;
  prescribed?: PrescribedWorkout | null;
  athlete_modifications?: unknown;
}

/** Contenu prescrit, sans ce qui ne se voit pas à la séance (couleur, fiches). */
function seen(blocs: readonly Bloc[], occurrence: number) {
  return blocs.map((b) => ({
    name: b.name,
    instructions: b.instructions,
    ex: b.exercices.map((e) => ({
      name: e.exercise_name, mode: e.mode, libre: e.libre_text, comment: (e as { comment?: string }).comment,
      params: e.mode === "libre" ? null : resolveExerciceParams(e.params, occurrence),
    })),
  }));
}

/** Même lecture pour une séance de l'historique d'un exercice (`useSessionWeekLogs`). */
export function weekLogPlan(
  log: { status: string; scheduledDate: string; athleteModifications: unknown; prescribed: PrescribedWorkout | null } | null,
  session: Pick<ProgSession, "blocs" | "success_criterion">,
  occurrence: number,
): PlanSource {
  return workoutPlanSource({
    status: log?.status ?? "planned", scheduled_date: log?.scheduledDate ?? "9999-12-31",
    athlete_modifications: log?.athleteModifications, prescribed: log?.prescribed,
  }, session, occurrence);
}

export function workoutPlanSource(
  log: LogLike,
  session: Pick<ProgSession, "blocs" | "success_criterion"> | null | undefined,
  occurrence: number,
  today: IsoDay = localIsoDay(),
): PlanSource {
  const day = (log.athlete_modifications as { coachOverride?: { blocs?: unknown[]; success_criterion?: string | null } } | null | undefined)?.coachOverride;
  const override = day?.blocs;
  const field = (override?.length ? day?.success_criterion : null) ?? session?.success_criterion;
  // L'adaptation du jour est enregistrée « à plat » : occurrence 1.
  const live: { blocs: Bloc[]; occurrence: number } = override?.length
    ? { blocs: override as Bloc[], occurrence: 1 }
    : { blocs: session?.blocs ?? [], occurrence };
  const liveCriterion = workoutCriterion({ success_criterion: field, blocs: live.blocs }, occurrence);
  const p = log.prescribed;
  if (!p?.blocs || !readsFrozen(log.status, log.scheduled_date, today)) {
    return { ...live, frozen: false, changed: false, criterion: liveCriterion };
  }
  const blocs = p.blocs as Bloc[];
  const occ = p.occurrence ?? occurrence;
  return {
    blocs,
    occurrence: occ,
    frozen: true,
    changed: live.blocs.length > 0 && !sameContent(seen(live.blocs, live.occurrence), seen(blocs, occ)),
    criterion: workoutCriterion({ success_criterion: p.success_criterion, blocs }, p.rank ?? occ),
  };
}
