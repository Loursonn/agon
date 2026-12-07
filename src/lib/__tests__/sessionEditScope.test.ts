import { describe, expect, it } from "vitest";
import { dayVersion, energyEditPlan, flattenBlocsToWeek, isEditableFromPlanning, logsToFreeze, opensInPreview } from "@/lib/sessionEditScope";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import type { Bloc } from "@/features/coach/components/programmation/types";

const bloc = (): Bloc => ({
  id: "b1",
  nom: "Force",
  exercices: [{
    id: "e1",
    nom: "Squat",
    multi_semaine: true,
    params: {
      "1": { nb_series: 4, reps: "8", charge: "60" },
      "2": { nb_series: 5, reps: "6", charge: "70" },
    },
  }],
} as unknown as Bloc);

describe("flattenBlocsToWeek", () => {
  it("garde les paramètres de la semaine demandée, à plat", () => {
    const [b] = flattenBlocsToWeek([bloc()], 2);
    const ex = b.exercices[0];
    expect(ex.multi_semaine).toBe(false);
    expect(ex.params).toMatchObject({ nb_series: 5, reps: "6", charge: "70" });
  });

  it("ne touche pas aux blocs d'origine", () => {
    const src = [bloc()];
    flattenBlocsToWeek(src, 2);
    expect(src[0].exercices[0].multi_semaine).toBe(true);
  });

  it("dayVersion n'ajoute pas de fiches vides", () => {
    expect(dayVersion({ blocs: [bloc()] }, 1)).not.toHaveProperty("fiches");
  });
});

describe("logsToFreeze", () => {
  const logs = [
    { id: "a", scheduled_date: "2026-11-30", hasOverride: false },
    { id: "b", scheduled_date: "2026-12-02", hasOverride: true },
    { id: "c", scheduled_date: "2026-12-07", hasOverride: false },
    { id: "d", scheduled_date: "2026-12-14", hasOverride: false },
  ];
  it("fige seulement les séances d'avant la date qui suivent encore le modèle", () => {
    expect(logsToFreeze(logs, "2026-12-07").map((l) => l.id)).toEqual(["a"]);
  });
});

describe("energyEditPlan", () => {
  const assignments = [
    { id: "past",   athlete_id: "lea", scheduled_date: "2026-11-30", touched: true },
    { id: "target", athlete_id: "lea", scheduled_date: "2026-12-07", touched: false },
    { id: "done",   athlete_id: "lea", scheduled_date: "2026-12-08", touched: true },
    { id: "next",   athlete_id: "lea", scheduled_date: "2026-12-14", touched: false },
    { id: "other",  athlete_id: "tom", scheduled_date: "2026-12-14", touched: false },
  ];
  const base = { athleteId: "lea", targetId: "target", date: "2026-12-07", assignments };

  it("uniquement : copie pour cette seule séance", () => {
    expect(energyEditPlan({ ...base, session: { athlete_id: null }, scope: "one" }))
      .toEqual({ inPlace: false, repoint: ["target"] });
  });

  it("et les suivantes : cet athlète, à partir de la date, hors séances faites", () => {
    expect(energyEditPlan({ ...base, session: { athlete_id: null }, scope: "following" }))
      .toEqual({ inPlace: false, repoint: ["target", "next"] });
  });

  it("séance propre à l'athlète utilisée seulement par les dates visées : modifiée sur place", () => {
    const own = [assignments[1], assignments[3]];
    expect(energyEditPlan({ ...base, assignments: own, session: { athlete_id: "lea" }, scope: "following" }))
      .toEqual({ inPlace: true, repoint: [] });
    expect(energyEditPlan({ ...base, assignments: [assignments[1]], session: { athlete_id: "lea" }, scope: "one" }))
      .toEqual({ inPlace: true, repoint: [] });
  });

  it("séance propre à l'athlète mais déjà faite ailleurs : copie", () => {
    expect(energyEditPlan({ ...base, session: { athlete_id: "lea" }, scope: "following" }).inPlace).toBe(false);
  });

  it("la séance cliquée est toujours visée, même absente de la liste", () => {
    expect(energyEditPlan({ ...base, assignments: [], session: { athlete_id: null }, scope: "following" }).repoint)
      .toEqual(["target"]);
  });
});

describe("isEditableFromPlanning", () => {
  const ev = (o: Partial<CalEvent>): CalEvent => ({ id: "x", title: "S", date: "2026-12-07", type: "workout", raw: {}, ...o });
  it("muscu à venir : oui ; faite ou commencée : non", () => {
    expect(isEditableFromPlanning(ev({ status: "planned", raw: { session_id: "s" } }))).toBe(true);
    expect(isEditableFromPlanning(ev({ status: "completed", raw: { session_id: "s" } }))).toBe(false);
    expect(isEditableFromPlanning(ev({ status: "in_progress", raw: { session_id: "s" } }))).toBe(false);
    expect(isEditableFromPlanning(ev({ status: "planned", raw: {} }))).toBe(false);
  });
  it("énergie : non si un bloc est fait ou si elle est notée", () => {
    const e = { type: "energy" as const, status: "planned", energySessionId: "es" };
    expect(isEditableFromPlanning(ev(e))).toBe(true);
    expect(isEditableFromPlanning(ev({ ...e, raw: { block_logs: { b: { done: true } } } }))).toBe(false);
    expect(isEditableFromPlanning(ev({ ...e, rpe: 6 }))).toBe(false);
  });
  it("seules les séances s'ouvrent en aperçu", () => {
    expect(opensInPreview(ev({ type: "energy" }))).toBe(true);
    expect(opensInPreview(ev({ type: "test" }))).toBe(false);
  });
});
