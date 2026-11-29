import { describe, expect, it } from "vitest";
import { buildWorkoutReview, formatDuration, formatTonnage, workoutDurationSec } from "@/lib/workoutReview";

const noIso = () => false;

describe("buildWorkoutReview", () => {
  it("met les séries faites en texte et calcule le tonnage", () => {
    const r = buildWorkoutReview(
      [{ exercices: [{ id: "a", exercise_name: "Squat", params: { charge_unit: "kg" } }] }],
      { a: [
        { kg: "80", reps: "8", done: true },
        { kg: "82,5", reps: "6", done: true },
        { kg: "85", reps: "5", done: false },
        { kg: "", reps: "", skipped: true },
      ] },
      noIso,
    );
    expect(r.blocs[0].letter).toBe("A");
    expect(r.blocs[0].exercises[0]).toEqual({ id: "a", name: "Squat", sets: ["80 kg × 8", "82,5 kg × 6"], skipped: 1, done: true });
    expect(r.setsDone).toBe(2);
    expect(r.tonnageKg).toBe(1135);
  });

  it("iso en secondes, %RM hors tonnage, libre coché, aucun tonnage → null", () => {
    const r = buildWorkoutReview(
      [{ exercices: [
        { id: "p", exercise_name: "Gainage", params: { charge_unit: "PDC", reps_mode: "iso" } },
        { id: "q", exercise_name: "Tirage", params: { charge_unit: "%RM" } },
        { id: "l", exercise_name: "Mobilité", mode: "libre" },
        { id: "n", exercise_name: "Pompes", params: { charge_unit: "PDC" } },
      ] }],
      { p: [{ reps: "30", done: true }], q: [{ kg: "70", reps: "5", done: true }], l: [{ done: true }], n: [{ reps: "12", done: true }] },
      (p) => p?.reps_mode === "iso",
    );
    const ex = r.blocs[0].exercises;
    expect(ex[0].sets).toEqual(["30 s"]);
    expect(ex[1].sets).toEqual(["70 % × 5"]);
    expect(ex[2]).toMatchObject({ done: true, sets: [] });
    expect(ex[3].sets).toEqual(["12 reps"]);
    expect(r.tonnageKg).toBeNull();
    expect(r.setsDone).toBe(4);
  });

  it("exercice sans série faite : pas coché", () => {
    const r = buildWorkoutReview([{ exercices: [{ id: "a", exercise_name: "Squat" }] }], {}, noIso);
    expect(r.blocs[0].exercises[0].done).toBe(false);
    expect(r.setsDone).toBe(0);
  });
});

describe("durée et formats", () => {
  it("préfère duration_s, sinon début → fin, sinon null", () => {
    expect(workoutDurationSec({ duration_s: 3000 })).toBe(3000);
    expect(workoutDurationSec({ started_at: "2026-11-29T10:00:00Z", completed_at: "2026-11-29T10:50:00Z" })).toBe(3000);
    expect(workoutDurationSec({ started_at: null, completed_at: "2026-11-29T10:50:00Z" })).toBeNull();
  });
  it("formate", () => {
    expect(formatDuration(48 * 60)).toBe("48 min");
    expect(formatDuration(65 * 60)).toBe("1 h 05");
    expect(formatTonnage(4250)).toBe("4 250 kg");
  });
});
