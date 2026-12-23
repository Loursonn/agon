/**
 * Aperçu d'un exercice avant de démarrer la séance (athlète) : parcours à plat
 * de la séance et prescription écrite en clair. Lecture seule, aucun calcul de
 * charge : on montre ce que le coach a écrit (« 80 kg », « 75 %RM »).
 */
import type { ExerciceParams, ParamValue } from "@/features/coach/components/programmation/types";
import type { WorkoutBlocData, WorkoutExerciceData } from "@/features/shared/hooks/useWorkoutSession";
import { formatReps, hasIso, isAllIso } from "@/lib/formatSetsReps";
import { blocLetter } from "@/lib/todayPreview";

export interface PreviewExercise {
  exercise: WorkoutExerciceData;
  blocLabel: string;
}

/** Tous les exercices de la séance, dans l'ordre (Précédent / Suivant). */
export function flattenExercises(blocs: WorkoutBlocData[]): PreviewExercise[] {
  return blocs.flatMap((bloc, i) =>
    bloc.exercices.map((exercise) => ({ exercise, blocLabel: `Bloc ${blocLetter(i)}` })),
  );
}

/** Nom affiché : un exercice libre peut ne pas en avoir. */
export function exerciseTitle(ex: Pick<WorkoutExerciceData, "exercise_name" | "mode">): string {
  return ex.exercise_name || (ex.mode === "libre" ? "Note libre" : "Exercice");
}

/** « 4 séries × 8 reps », « 3 séries × 30 s · Iso », « 3 séries × 8 / 6 / 4 reps ». */
export function setsRepsText(p: ExerciceParams): string {
  const nb = p.nb_series ?? 0;
  const unit = p.cluster || isAllIso(p) ? "" : " reps";
  return `${nb} ${nb === 1 ? "série" : "séries"} × ${formatReps(p)}${unit}${hasIso(p) ? " · Iso" : ""}`;
}

/** Une valeur si elle est la même partout, sinon une par série : « 80 / 85 / 90 ». */
function perSet<T extends string | number>(
  pv: ParamValue<T | null> | undefined,
  nbSeries: number,
  isSet: (v: T) => boolean = () => true,
): string | null {
  if (!pv) return null;
  const n = Math.max(nbSeries, 1);
  const raw = pv.mode === "global" ? [pv.value] : Array.from({ length: n }, (_, i) => pv.values?.[i]);
  const parts = raw.map((v) => (v == null || v === "" || !isSet(v) ? null : String(v).replace(".", ",")));
  if (parts.every((v) => v === null)) return null;
  return parts.every((v) => v === parts[0]) ? parts[0] : parts.map((v) => v ?? "—").join(" / ");
}

/** Charge prescrite : « 80 kg », « 75 %RM », « Poids du corps ». `null` si aucune. */
export function chargeText(p: ExerciceParams): string | null {
  if (p.charge_unit === "PDC") return "Poids du corps";
  const v = perSet(p.charge, p.nb_series, (kg) => kg > 0);
  return v === null ? null : `${v} ${p.charge_unit}`;
}

/** Lignes de la fiche d'un exercice ; seules les valeurs prescrites y sont. */
export function prescriptionRows(p: ExerciceParams): { label: string; value: string }[] {
  const rows: { label: string; value: string | null }[] = [
    { label: "Séries", value: setsRepsText(p) },
    { label: "Charge", value: chargeText(p) },
    { label: "RIR", value: perSet(p.rir, p.nb_series) },
    { label: "Tempo", value: perSet(p.tempo, p.nb_series) },
  ];
  return rows.filter((r): r is { label: string; value: string } => r.value !== null);
}
