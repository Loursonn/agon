/**
 * Ce qui était prévu le jour de la séance (muscu). Une séance faite ou passée
 * se relit avec son prévu figé (`workout_logs.prescribed`), pas avec le
 * programme d'aujourd'hui. Sans prévu figé (séances d'avant la règle), on garde
 * le programme actuel, comme avant.
 */
import type { Bloc, ProgSession } from "@/features/coach/components/programmation/types";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { sameContent, type PrescribedWorkout } from "@shared/domain/sessionEntry";
import { workoutPlanOf } from "@shared/domain/workoutPlan";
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
  // Quelle version lire : règle commune à l'app, au bilan et à l'API.
  const { live, ...plan } = workoutPlanOf(log, session, occurrence, today);
  const blocs = plan.blocs as Bloc[];
  return {
    blocs,
    occurrence: plan.occurrence,
    frozen: plan.frozen,
    changed: plan.frozen && live.blocs.length > 0
      && !sameContent(seen(live.blocs as Bloc[], live.occurrence), seen(blocs, plan.occurrence)),
    criterion: plan.criterion,
  };
}
