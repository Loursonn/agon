import { describe, expect, it } from "vitest";
import { isWorkoutStarted } from "@/lib/workoutStart";

describe("isWorkoutStarted", () => {
  it("lien direct sur une séance à faire : aperçu", () => {
    expect(isWorkoutStarted({ id: "w1", status: "planned", sets: { a: [{ done: false }] } })).toBe(false);
  });
  it("une autre séance active ne démarre pas celle-ci", () => {
    expect(isWorkoutStarted({ id: "w1", activeId: "w2" })).toBe(false);
  });
  it("démarrée : bouton Démarrer, clôture demandée, séance active, en cours, série saisie", () => {
    expect(isWorkoutStarted({ id: "w1", startNow: true })).toBe(true);
    expect(isWorkoutStarted({ id: "w1", finishRequested: true })).toBe(true);
    expect(isWorkoutStarted({ id: "w1", activeId: "w1" })).toBe(true);
    expect(isWorkoutStarted({ id: "w1", status: "in_progress" })).toBe(true);
    expect(isWorkoutStarted({ id: "w1", sets: { a: [{ done: false }, { skipped: true }] } })).toBe(true);
  });
  it("sans id : jamais", () => {
    expect(isWorkoutStarted({ id: undefined, startNow: true })).toBe(false);
  });
});
