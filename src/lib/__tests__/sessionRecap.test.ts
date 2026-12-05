import { describe, it, expect } from "vitest";
import {
  applyEditToOccurrenceOnly,
  bestSet,
  copyRealiseParams,
  progressVsPrevious,
  recapStats,
  setOccurrenceOnly,
} from "@/lib/sessionRecap";
import { resolveExerciceParams } from "@/lib/sessionOccurrence";
import { defaultExerciceParams } from "@/features/coach/components/programmation/types";
import type { Bloc, Exercice, ExerciceParams } from "@/features/coach/components/programmation/types";

const params = (nb: number, kg: number | null = 80): ExerciceParams => ({
  ...defaultExerciceParams(nb),
  reps: { mode: "global", value: 8 },
  reps_max: { mode: "global", value: 12 },
  charge_unit: "kg",
  charge: { mode: "global", value: kg },
});
const exo = (id: string, p: Exercice["params"]): Exercice => ({
  id, exercise_id: id, exercise_name: id.toUpperCase(), mode: "classique", sort_order: 0, params: p,
});
const bloc = (exercices: Exercice[]): Bloc => ({ id: "b", name: "B", series_mode: "libre", timing_mode: "libre", exercices } as Bloc);
const done = (kg: number | null, reps: number) => ({ done: true, kg, reps });

describe("copyRealiseParams", () => {
  it("meilleure charge réalisée + fourchette de reps prévue", () => {
    const out = copyRealiseParams(params(3, 80), [done(80, 10), done(85, 8), { done: false, kg: 90, reps: 0 }]);
    expect(out.charge).toEqual({ mode: "global", value: 85 });
    expect(out.charge_unit).toBe("kg");
    expect(out.reps).toEqual({ mode: "global", value: 8 });
    expect(out.reps_max).toEqual({ mode: "global", value: 12 });
  });
  it("reps prévues à 0 : fourchette de reps réalisée", () => {
    const p = { ...params(3, null), reps: { mode: "global" as const, value: 0 }, reps_max: undefined };
    const out = copyRealiseParams(p, [done(45, 6), done(45, 5), done(45, 4)]);
    expect(out.reps).toEqual({ mode: "global", value: 4 });
    expect(out.reps_max).toEqual({ mode: "global", value: 6 });
    expect(out.charge).toEqual({ mode: "global", value: 45 });
    expect(out.nb_series).toBe(3);
  });
  it("sans charge réalisée : prévu inchangé", () => {
    const p = { ...params(3), charge_unit: "%RM" as const, charge: { mode: "global" as const, value: 75 } };
    expect(copyRealiseParams(p, [done(null, 8)])).toEqual(p);
  });
});

describe("setOccurrenceOnly", () => {
  it("modifie la S+1 sans toucher les suivantes", () => {
    const ex = exo("a", { "1": params(3, 80) });
    const out = setOccurrenceOnly(ex, 2, params(4, 90));
    expect(resolveExerciceParams(out.params, 1)?.charge).toEqual({ mode: "global", value: 80 });
    expect(resolveExerciceParams(out.params, 2)?.nb_series).toBe(4);
    expect(resolveExerciceParams(out.params, 3)?.charge).toEqual({ mode: "global", value: 80 });
    expect(resolveExerciceParams(out.params, 7)?.nb_series).toBe(3);
  });
  it("garde l'occurrence suivante si elle a déjà ses valeurs", () => {
    const ex = exo("a", { "1": params(3, 80), "3": params(5, 100) });
    const out = setOccurrenceOnly(ex, 2, params(4, 90));
    expect(resolveExerciceParams(out.params, 3)?.nb_series).toBe(5);
  });
});

describe("applyEditToOccurrenceOnly", () => {
  it("params de la S+1 seulement, méthode et consigne sur l'exercice", () => {
    const original = exo("a", { "1": params(3, 80) });
    const edited: Exercice = { ...original, mode: "methode", methode_id: "m1", comment: "lent", params: { "1": params(3, 80), "2": params(3, 70) } };
    const out = applyEditToOccurrenceOnly(original, edited, 2);
    expect(out.methode_id).toBe("m1");
    expect(out.comment).toBe("lent");
    expect(resolveExerciceParams(out.params, 2)?.charge).toEqual({ mode: "global", value: 70 });
    expect(resolveExerciceParams(out.params, 3)?.charge).toEqual({ mode: "global", value: 80 });
  });
  it("demande de vidéo sur la S+1 seulement", () => {
    const original = exo("a", { "1": params(3) });
    const edited = { ...original, video_request: { "2": { requested: true } } };
    const out = applyEditToOccurrenceOnly(original, edited, 2);
    expect(out.video_request?.["2"]?.requested).toBe(true);
    expect(out.video_request?.["3"]?.requested).toBe(false);
  });
});

describe("recapStats", () => {
  const blocs = [bloc([exo("a", { "1": params(3) }), exo("b", { "1": params(2) })])];
  it("séries, tonnage, sautées", () => {
    const s = recapStats(blocs, { a: [done(80, 8), done(80, 8), { done: false, skipped: true, kg: null, reps: 0 }], b: [done(20, 10), done(20, 10)] }, 1);
    expect(s.setsDone).toBe(4);
    expect(s.setsPlanned).toBe(5);
    expect(s.setsSkipped).toBe(1);
    expect(s.tonnage).toBe(80 * 8 * 2 + 20 * 10 * 2);
    expect(s.skippedExos).toEqual([{ id: "a", name: "A", count: 1 }]);
  });
  it("rien saisi : pas de séries sautées", () => {
    expect(recapStats(blocs, {}, 1).setsSkipped).toBe(0);
  });
});

describe("progrès", () => {
  it("meilleure série = e1RM le plus haut", () => {
    expect(bestSet([done(80, 10), done(90, 3)])).toEqual({ kg: 80, reps: 10 });
  });
  it("+kg, ou +reps à charge égale", () => {
    const blocs = [bloc([exo("a", { "1": params(3) }), exo("b", { "1": params(3) }), exo("c", { "1": params(3) })])];
    const out = progressVsPrevious(
      blocs,
      { a: [done(85, 6)], b: [done(null, 9)], c: [done(50, 8)] },
      { a: [done(82.5, 6)], b: [done(null, 8)], c: [done(50, 8)] },
    );
    expect(out.map((p) => p.label)).toEqual(["+2,5 kg", "+1 rep"]);
  });
});
