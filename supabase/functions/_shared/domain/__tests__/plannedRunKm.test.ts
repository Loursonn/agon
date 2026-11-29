import { describe, expect, it } from "vitest";
import {
  isPlannedRunSession,
  plannedKmBetween,
  plannedKmText,
  plannedRuns,
  plannedStepsKm,
  runPlanNeeds,
  type PlannedRunInput,
  type RunPlanContext,
} from "../plannedRunKm";
import type { PlanStepForLoad } from "../trainingLoad";

const noRefs: RunPlanContext = { bounds: null, fcmax: null, speedRefs: {}, s1Kmh: null, csKmh: null };
const refs: RunPlanContext = { bounds: [140, 160], fcmax: 195, speedRefs: { VMA: 18 }, s1Kmh: 10, csKmh: 15 };

const time = (s: number, target?: PlanStepForLoad["target"], role = "work"): PlanStepForLoad =>
  ({ type: "interval", role, duration: { kind: "time", value: s }, target: target ?? { kind: "none" } });
const dist = (m: number, role = "work"): PlanStepForLoad =>
  ({ type: "interval", role, duration: { kind: "distance", value: m }, target: { kind: "none" } });
const pace = (sPerKm: number) => ({ kind: "pace", min_s_per_unit: sPerKm, max_s_per_unit: sPerKm, unit: "min_per_km" });

describe("plannedStepsKm", () => {
  it("prend la distance indiquée", () => {
    expect(plannedStepsKm([dist(5000)], noRefs)).toEqual({ km: 5, complete: true });
  });

  it("durée × allure : 30 min à 5:00/km = 6 km", () => {
    expect(plannedStepsKm([time(1800, pace(300))], noRefs)).toEqual({ km: 6, complete: true });
  });

  it("durée en % VMA avec la VMA de l'athlète : 10 min à 100 % de 18 km/h = 3 km", () => {
    const r = plannedStepsKm([time(600, { kind: "pace_test_pct", test_metric: "VMA", min: 100, max: 100 })], refs);
    expect(r?.km).toBeCloseTo(3, 5);
    expect(r?.complete).toBe(true);
  });

  it("% VMA sans VMA connue : pas de km inventés", () => {
    expect(plannedStepsKm([time(600, { kind: "pace_test_pct", test_metric: "VMA", min: 100, max: 100 })], noRefs))
      .toEqual({ km: 0, complete: false });
  });

  it("zone FC → vitesse de sa zone (Z2 = S1) : 60 min en Z2 à S1 10 km/h = 10 km", () => {
    // Zone 3 sur 5 de l'éditeur = zone YOXX 2.
    const r = plannedStepsKm([time(3600, { kind: "hr_zone", zone: 3 })], refs);
    expect(r?.km).toBeCloseTo(10, 5);
    expect(r?.complete).toBe(true);
  });

  it("zone FC sans vitesse critique : séance sans allure", () => {
    expect(plannedStepsKm([time(3600, { kind: "hr_zone", zone: 2 })], noRefs)?.complete).toBe(false);
  });

  it("répétitions et récup entre les répétitions (rep − 1 fois)", () => {
    const steps: PlanStepForLoad[] = [
      { type: "group", repeat: 10, children: [dist(400)], rest_between: dist(200, "recovery") },
    ];
    // 10 × 400 + 9 × 200 = 5,8 km
    expect(plannedStepsKm(steps, noRefs)).toEqual({ km: 5.8, complete: true });
  });

  it("repos = 0 km, échauffement sans cible = vitesse de la zone 1", () => {
    const r = plannedStepsKm([time(600, undefined, "warmup"), time(120, undefined, "rest")], refs);
    // 10 min à 9 km/h = 1,5 km
    expect(r?.km).toBeCloseTo(1.5, 5);
    expect(r?.complete).toBe(true);
  });

  it("effort sans cible ou au bouton : compté à part, le reste chiffré", () => {
    const steps: PlanStepForLoad[] = [dist(2000), time(600), { type: "interval", role: "work", duration: { kind: "lap_button" } }];
    expect(plannedStepsKm(steps, noRefs)).toEqual({ km: 2, complete: false });
  });

  it("exercices sans distance ignorés ; liste vide → null", () => {
    expect(plannedStepsKm([{ type: "exercise", duration: { kind: "time", value: 60 } }], noRefs)).toBeNull();
    expect(plannedStepsKm([], noRefs)).toBeNull();
  });
});

describe("isPlannedRunSession", () => {
  const base = { status: "planned", sessionKind: "footing", modality: null };
  it("types de course, sport course ou absent", () => {
    expect(isPlannedRunSession(base)).toBe(true);
    expect(isPlannedRunSession({ ...base, sessionKind: "autre", modality: "course" })).toBe(true);
  });
  it("exclut vélo, spécifique, autre sans sport, séance passée", () => {
    expect(isPlannedRunSession({ ...base, modality: "velo" })).toBe(false);
    expect(isPlannedRunSession({ ...base, sessionKind: "specifique", modality: "course" })).toBe(false);
    expect(isPlannedRunSession({ ...base, sessionKind: "autre" })).toBe(false);
    expect(isPlannedRunSession({ ...base, status: "skipped" })).toBe(false);
  });
  it("une séance réalisée reste dans le prévisionnel", () => {
    expect(isPlannedRunSession({ ...base, status: "completed" })).toBe(true);
  });
});

describe("plannedRuns + plannedKmBetween + plannedKmText", () => {
  const row = (id: string, day: string, intervals: PlanStepForLoad[] | null, extra: Partial<PlannedRunInput> = {}): PlannedRunInput =>
    ({ id, day, status: "planned", sessionKind: "footing", modality: null, intervals, totalDistanceM: null, ...extra });

  it("somme la semaine, compte les séances sans allure à part", () => {
    const runs = plannedRuns([
      row("a", "2026-11-23", [time(1800, pace(300))]),     // 6 km
      row("b", "2026-11-25", [dist(10000)]),                // 10 km
      row("c", "2026-11-27", [time(2400)]),                 // sans allure
      row("d", "2026-11-28", [dist(8000)], { modality: "velo" }), // hors course
      row("e", "2026-12-01", [dist(12000)]),                // semaine suivante
    ], noRefs);
    const s = plannedKmBetween(runs, "2026-11-23", "2026-11-29");
    expect(s).toEqual({ km: 16, sessions: 3, missing: 1 });
    expect(plannedKmText(s)).toEqual({ total: "16 km prévus", note: "dont 1 séance sans allure" });
  });

  it("séance sans étapes : repli sur la distance totale, sinon sans allure", () => {
    const runs = plannedRuns([row("a", "2026-11-23", null, { totalDistanceM: 4500 }), row("b", "2026-11-24", null)], noRefs);
    expect(plannedKmBetween(runs, "2026-11-23", "2026-11-29")).toEqual({ km: 4.5, sessions: 2, missing: 1 });
  });

  it("rien de chiffrable → « — », aucune séance → rien à afficher", () => {
    const runs = plannedRuns([row("a", "2026-11-23", [time(1800)]), row("b", "2026-11-24", [time(1800)])], noRefs);
    expect(plannedKmText(plannedKmBetween(runs, "2026-11-23", "2026-11-29")))
      .toEqual({ total: "— km prévus", note: "dont 2 séances sans allure" });
    expect(plannedKmText(plannedKmBetween([], "2026-11-23", "2026-11-29"))).toBeNull();
  });
});

describe("runPlanNeeds", () => {
  const row = (intervals: PlanStepForLoad[]): PlannedRunInput =>
    ({ id: "x", day: "2026-11-23", status: "planned", sessionKind: "footing", modality: null, intervals, totalDistanceM: null });
  it("allure ou distance seules : ni VC ni bornes", () => {
    expect(runPlanNeeds([row([dist(5000), time(600, pace(300))])])).toEqual({ speeds: false, bounds: false });
  });
  it("zone FC : VC ; bpm : VC et bornes ; échauffement sans cible : VC", () => {
    expect(runPlanNeeds([row([time(600, { kind: "hr_zone", zone: 2 })])])).toEqual({ speeds: true, bounds: false });
    expect(runPlanNeeds([row([time(600, { kind: "hr_bpm", min: 140, max: 150 })])])).toEqual({ speeds: true, bounds: true });
    expect(runPlanNeeds([row([time(600, undefined, "warmup")])])).toEqual({ speeds: true, bounds: false });
  });
});
