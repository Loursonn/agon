import type { PerformedExercise, PlannedExercise } from "@/features/shared/types/retours.types";

/** Lettre d'un bloc : A, B… Z, puis A2, B2… */
export function blocLetter(index: number): string {
  const round = Math.floor(index / 26);
  return String.fromCharCode(65 + (index % 26)) + (round > 0 ? String(round + 1) : "");
}

/** Repère d'un exercice : « A » s'il est seul dans son bloc, sinon « A1 », « A2 »… */
export function exerciseMark(blocIndex: number, exerciseIndex: number, exerciseCount: number): string {
  return blocLetter(blocIndex) + (exerciseCount > 1 ? String(exerciseIndex + 1) : "");
}

export interface BlocGroup {
  key: string;
  /** Position du bloc dans la séance ; null = exercices sans bloc connu. */
  index: number | null;
  name: string | null;
  color: string | null;
  exerciseIds: string[];
}

/**
 * Exercices d'une séance (prévus puis ajoutés par l'athlète) rangés par bloc, dans l'ordre de la séance.
 * Ancien programme sans blocs : un seul groupe sans lettre. Aucun exercice n'est perdu.
 */
export function groupExercisesByBloc(planned: readonly PlannedExercise[], performed: readonly PerformedExercise[]): BlocGroup[] {
  const groups = new Map<string, BlocGroup>();
  const seen = new Set<string>();
  const put = (key: string, meta: Omit<BlocGroup, "key" | "exerciseIds">, id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const g = groups.get(key) ?? { key, ...meta, exerciseIds: [] };
    g.exerciseIds.push(id);
    groups.set(key, g);
  };
  for (const p of planned) {
    if (p.bloc_index == null) put("none", { index: null, name: null, color: null }, p.exercise_id);
    else put(`b${p.bloc_index}`, { index: p.bloc_index, name: p.bloc_name ?? null, color: p.bloc_color ?? null }, p.exercise_id);
  }
  const hasBlocs = [...groups.values()].some((g) => g.index != null);
  for (const p of performed) {
    // Hors programme : rangé à part, sauf si la séance n'a pas de blocs du tout.
    put(hasBlocs ? "added" : "none", { index: null, name: hasBlocs ? "Ajoutés par l'athlète" : null, color: null }, p.exercise_id);
  }
  return [...groups.values()];
}
