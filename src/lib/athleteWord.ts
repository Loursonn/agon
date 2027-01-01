import { addedExercisesOf } from "@/lib/addedExercises";
import { energyComment } from "@/lib/energy/energyComment";
import type { WorkoutLog } from "@/api/workouts";
import type { EnergyAssignment } from "@/api/energy";

/**
 * Mot de l'athlète sur une séance, ouvert par la notification « Un mot sur une
 * séance » (`?mot=workout:<id>` ou `?mot=energy:<id>`).
 */
export interface AthleteWord {
  title: string;
  day: string;
  rpe: number | null;
  /** Mot sur la séance entière. */
  comment: string | null;
  exercises: { id: string; name: string; comment: string }[];
}

export type WordTarget = { kind: "workout" | "energy"; id: string };

export function parseWordTarget(raw: string | null | undefined): WordTarget | null {
  const m = /^(workout|energy):([0-9a-f-]{36})$/i.exec(raw ?? "");
  return m ? { kind: m[1].toLowerCase() as WordTarget["kind"], id: m[2] } : null;
}

const clean = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Nom des exercices par identifiant : prévu figé ce jour-là, puis exercices ajoutés par l'athlète. */
function exerciseNames(log: Pick<WorkoutLog, "prescribed" | "athlete_modifications">): Map<string, string> {
  const names = new Map<string, string>();
  for (const b of log.prescribed?.blocs ?? []) {
    const list = (b as { exercices?: unknown } | null)?.exercices;
    if (!Array.isArray(list)) continue;
    for (const e of list as { id?: unknown; exercise_name?: unknown }[]) {
      const name = clean(e?.exercise_name);
      if (typeof e?.id === "string" && name) names.set(e.id, name);
    }
  }
  for (const a of addedExercisesOf(log.athlete_modifications as never)) names.set(a.id, a.name);
  return names;
}

export function workoutWord(log: Pick<WorkoutLog, "session_name" | "scheduled_date" | "rpe_score" | "prescribed" | "athlete_modifications">): AthleteWord {
  const mods = log.athlete_modifications as { sessionComment?: unknown; exerciceComments?: Record<string, unknown> } | null;
  const names = exerciseNames(log);
  return {
    title: log.session_name || "Séance",
    day: log.scheduled_date,
    rpe: log.rpe_score,
    comment: clean(mods?.sessionComment),
    exercises: Object.entries(mods?.exerciceComments ?? {}).flatMap(([id, v]) => {
      const comment = clean(v);
      return comment ? [{ id, name: names.get(id) ?? "Exercice", comment }] : [];
    }),
  };
}

export function energyWord(a: EnergyAssignment): AthleteWord {
  return {
    title: a.energy_sessions?.name ?? "Séance d'énergie",
    day: a.scheduled_date,
    rpe: a.rpe_score ?? null,
    comment: energyComment(a.notes),
    exercises: [],
  };
}
