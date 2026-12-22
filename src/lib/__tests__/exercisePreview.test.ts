import { describe, expect, it } from "vitest";
import { defaultExerciceParams, type ExerciceParams } from "@/features/coach/components/programmation/types";
import type { WorkoutBlocData, WorkoutExerciceData } from "@/features/shared/hooks/useWorkoutSession";
import { chargeText, exerciseTitle, flattenExercises, prescriptionRows, setsRepsText } from "../exercisePreview";

const params = (p: Partial<ExerciceParams> = {}): ExerciceParams => ({ ...defaultExerciceParams(3), ...p });
const ex = (id: string): WorkoutExerciceData => ({ id, exercise_name: id, params: params(), mode: "classique" });
const bloc = (id: string, exercices: WorkoutExerciceData[]): WorkoutBlocData => ({ id, name: id, series_mode: "libre", timing_mode: "libre", exercices });

describe("exercisePreview", () => {
  it("parcourt tous les blocs dans l'ordre", () => {
    const items = flattenExercises([bloc("b1", [ex("a"), ex("b")]), bloc("b2", []), bloc("b3", [ex("c")])]);
    expect(items.map((i) => [i.exercise.id, i.blocLabel])).toEqual([["a", "Bloc A"], ["b", "Bloc A"], ["c", "Bloc C"]]);
  });

  it("séries × reps, secondes et valeurs par série", () => {
    expect(setsRepsText(params())).toBe("3 séries × 8 reps");
    expect(setsRepsText(params({ nb_series: 1 }))).toBe("1 série × 8 reps");
    expect(setsRepsText(params({ reps: { mode: "global", value: 30 }, reps_mode: { mode: "global", value: "iso" } }))).toBe("3 séries × 30 s · Iso");
    expect(setsRepsText(params({ reps: { mode: "par_serie", values: [8, 6, 4] } }))).toBe("3 séries × 8 / 6 / 4 reps");
  });

  it("charge comme écrite par le coach, rien si elle n'est pas prescrite", () => {
    expect(chargeText(params())).toBeNull();
    expect(chargeText(params({ charge: { mode: "global", value: 82.5 } }))).toBe("82,5 kg");
    expect(chargeText(params({ charge_unit: "%RM", charge: { mode: "global", value: 75 } }))).toBe("75 %RM");
    expect(chargeText(params({ charge: { mode: "par_serie", values: [80, 85, 90] } }))).toBe("80 / 85 / 90 kg");
    // Une valeur restée d'un ancien réglage en kg n'est pas prescrite au poids du corps.
    expect(chargeText(params({ charge_unit: "PDC", charge: { mode: "global", value: 80 } }))).toBe("Poids du corps");
  });

  it("n'affiche que les valeurs prescrites, RIR 0 compris", () => {
    expect(prescriptionRows(params({ rir: { mode: "global", value: null } })).map((r) => r.label)).toEqual(["Séries"]);
    expect(prescriptionRows(params({ rir: { mode: "global", value: 0 }, tempo: { mode: "global", value: "3010" } }))).toEqual([
      { label: "Séries", value: "3 séries × 8 reps" },
      { label: "RIR", value: "0" },
      { label: "Tempo", value: "3010" },
    ]);
  });

  it("un exercice libre sans nom s'appelle « Note libre »", () => {
    expect(exerciseTitle({ exercise_name: "", mode: "libre" })).toBe("Note libre");
  });
});
