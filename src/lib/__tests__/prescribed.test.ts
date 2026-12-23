import { describe, expect, it } from "vitest";
import type { Bloc } from "@/features/coach/components/programmation/types";
import { workoutPlanSource } from "../prescribed";

const bloc = (series: number, extra = {}) => [{
  id: "b", name: "Force", exercices: [{ id: "e", exercise_name: "Squat", mode: "classique", params: { nb_series: series } }], ...extra,
}] as unknown as Bloc[];
const TODAY = "2026-12-23";
const log = (o = {}) => ({ status: "completed", scheduled_date: "2026-12-20", prescribed: { v: 1, occurrence: 2, blocs: bloc(4) }, ...o });

describe("prévu d'une séance de muscu", () => {
  it("séance faite : prévu figé, et « programme modifié depuis »", () => {
    const p = workoutPlanSource(log(), { blocs: bloc(6) }, 3, TODAY);
    expect(p).toMatchObject({ frozen: true, changed: true, occurrence: 2 });
    expect((p.blocs[0].exercices[0].params as { nb_series: number }).nb_series).toBe(4);
  });
  it("une couleur changée n'est pas un programme modifié ; une séance retirée non plus", () => {
    expect(workoutPlanSource(log(), { blocs: bloc(4, { color: "red" }) }, 2, TODAY).changed).toBe(false);
    expect(workoutPlanSource(log(), null, 2, TODAY)).toMatchObject({ frozen: true, changed: false });
  });
  it("séance du jour pas terminée, ou sans prévu figé : programme actuel", () => {
    expect(workoutPlanSource(log({ status: "planned", scheduled_date: TODAY }), { blocs: bloc(6) }, 3, TODAY)).toMatchObject({ frozen: false, occurrence: 3 });
    expect(workoutPlanSource(log({ prescribed: null }), { blocs: bloc(6) }, 3, TODAY).frozen).toBe(false);
    expect(workoutPlanSource(log({ prescribed: { v: 1, blocs: null } }), { blocs: bloc(6) }, 3, TODAY).frozen).toBe(false);
  });
  it("critère écrit dans l'adaptation du jour : il passe avant celui du programme", () => {
    const mods = { coachOverride: { blocs: bloc(2), success_criterion: "du jour" } };
    expect(workoutPlanSource(log({ prescribed: null, athlete_modifications: mods }), { blocs: bloc(6), success_criterion: "du programme" }, 3, TODAY).criterion).toBe("du jour");
  });
  it("adaptation du jour : occurrence 1, critère du rang réel", () => {
    const mods = { coachOverride: { blocs: bloc(2) } };
    const live = workoutPlanSource(log({ prescribed: null, athlete_modifications: mods }), { blocs: bloc(6), success_criterion: { "3": "100 kg" } }, 3, TODAY);
    expect(live).toMatchObject({ occurrence: 1, criterion: "100 kg" });
    const frozen = workoutPlanSource(log({ athlete_modifications: mods, prescribed: { v: 1, occurrence: 1, rank: 3, blocs: bloc(2), success_criterion: { "3": "100 kg" } } }), { blocs: bloc(6) }, 3, TODAY);
    expect(frozen).toMatchObject({ frozen: true, changed: false, criterion: "100 kg" });
  });
});
