import { describe, expect, it } from "vitest";
import { allSetsToMods, buildExSets } from "@/features/athlete/components/workout-detail/workoutDetailUtils";
import type { AllSets } from "@/features/athlete/components/workout-detail/workoutDetailTypes";
import type { WorkoutExerciceData } from "@/features/shared/hooks/useWorkoutSession";

// Squat prescrit en 3 séries.
const squat: WorkoutExerciceData = {
  id: "squat", exercise_name: "Squat", mode: "classique", params: {
    nb_series: 3, reps: { mode: "global", value: 5 }, reps_mode: { mode: "global", value: "EC" },
    charge_unit: "kg", charge: { mode: "global", value: 100 }, rir: { mode: "global", value: 2 }, tempo: { mode: "global", value: "" },
  },
};
const row = (done = false) => ({ kg: "100", reps: "5", rir: "", done, skipped: false });

describe("série bonus retirée avant le retour de l'enregistrement", () => {
  it("la relecture serveur (encore à 4 séries) ne remet pas la série retirée", () => {
    // 1. L'athlète ajoute une série bonus : 4 lignes, enregistrement envoyé.
    const withBonus: AllSets = { squat: [row(true), row(), row(), { ...row(), kg: "" }] };
    const sentWithBonus = allSetsToMods(withBonus, {}).sessionSets!.squat;
    expect(sentWithBonus).toHaveLength(4);
    // 2. Il la retire aussitôt : 3 lignes à l'écran.
    const local = withBonus.squat.slice(0, 3);
    // 3. L'écho du 1er enregistrement revient avec 4 séries → resynchro.
    const rows = buildExSets(squat, sentWithBonus, local);
    expect(rows).toHaveLength(3);
    expect(rows).toEqual(local);
  });

  it("à l'ouverture (rien à l'écran), les séries bonus enregistrées sont bien affichées", () => {
    const saved = [{ done: true, kg: 100, reps: 5 }, { done: true }, { done: true }, { done: true, kg: 90, reps: 8 }];
    expect(buildExSets(squat, saved, undefined)).toHaveLength(4);
  });

  it("jamais moins de lignes que la prescription", () => {
    expect(buildExSets(squat, undefined, [row()])).toHaveLength(3);
  });
});
