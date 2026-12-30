import { describe, expect, it } from "vitest";
import { parseWordTarget, workoutWord } from "../athleteWord";

const ID = "00000000-0000-4000-a000-0000000000e1";

describe("mot de l'athlète", () => {
  it("lit la séance visée, refuse le reste", () => {
    expect(parseWordTarget(`workout:${ID}`)).toEqual({ kind: "workout", id: ID });
    expect(parseWordTarget(`energy:${ID}`)?.kind).toBe("energy");
    for (const bad of [null, "", "workout:x", `test:${ID}`]) expect(parseWordTarget(bad)).toBeNull();
  });

  it("nomme les exercices (prévu ou ajoutés) et écarte les mots vides", () => {
    const w = workoutWord({
      session_name: "Force", scheduled_date: "2026-12-29", rpe_score: 8,
      prescribed: { v: 1, blocs: [{ exercices: [{ id: "a", exercise_name: "Squat" }, { id: "b", exercise_name: "Fente" }] }] },
      athlete_modifications: {
        sessionComment: "  dur  ", exerciceComments: { a: "genou qui tire", b: " ", "added-1": "bien", z: "perdu" },
        addedExercises: [{ id: "added-1", name: "Gainage" }],
      } as never,
    });
    expect(w.comment).toBe("dur");
    expect(w.exercises.map((e) => `${e.name} : ${e.comment}`)).toEqual(["Squat : genou qui tire", "Gainage : bien", "Exercice : perdu"]);
  });
});
