import { describe, expect, it } from "vitest";
import { blocLetter, exerciseMark, groupExercisesByBloc } from "../blocGroups";
import type { PerformedExercise, PlannedExercise } from "@/features/shared/types/retours.types";

const plan = (id: string, bloc?: number, name = ""): PlannedExercise => ({
  exercise_id: id, exercise_name: id, sets: 3, reps_range: "8", kg: null, rir: null, method: null,
  ...(bloc == null ? {} : { bloc_index: bloc, bloc_name: name, bloc_color: null }),
});
const done = (id: string): PerformedExercise => ({ exercise_id: id, exercise_name: id, sets: [] });

describe("groupes d'exercices par bloc", () => {
  it("lettres : A, B, Z puis A2", () => {
    expect([0, 1, 25, 26].map(blocLetter)).toEqual(["A", "B", "Z", "A2"]);
  });

  it("numéro seulement si le bloc a plusieurs exercices", () => {
    expect(exerciseMark(0, 0, 1)).toBe("A");
    expect(exerciseMark(1, 1, 2)).toBe("B2");
  });

  it("range les exercices par bloc, dans l'ordre", () => {
    const g = groupExercisesByBloc([plan("a1", 0, "Force"), plan("a2", 0, "Force"), plan("b1", 1)], [done("b1"), done("a1")]);
    expect(g.map((x) => [x.index, x.name, x.exerciseIds])).toEqual([[0, "Force", ["a1", "a2"]], [1, "", ["b1"]]]);
  });

  it("exercice ajouté par l'athlète : groupe à part, jamais perdu", () => {
    const g = groupExercisesByBloc([plan("a1", 0)], [done("a1"), done("x")]);
    expect(g[1]).toMatchObject({ index: null, name: "Ajoutés par l'athlète", exerciseIds: ["x"] });
  });

  it("ancien programme sans bloc : un seul groupe sans lettre", () => {
    expect(groupExercisesByBloc([plan("a")], [done("a"), done("b")])).toEqual([
      { key: "none", index: null, name: null, color: null, exerciseIds: ["a", "b"] },
    ]);
  });
});
