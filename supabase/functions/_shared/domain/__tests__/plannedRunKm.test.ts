import { describe, expect, it } from "vitest";
import {
  isPlannedRunSession,
  paceOfRpe,
  paceOfText,
  plannedKmBetween,
  plannedKmText,
  plannedRuns,
  plannedStepsKm,
  rpeInText,
  runPlanContextFromRefs,
  runPlanNeeds,
  type PlannedRunInput,
  type RunPlanContext,
} from "../plannedRunKm";
import type { PlanStepForLoad } from "../trainingLoad";

const noRefs: RunPlanContext = { bounds: null, fcmax: null, speedRefs: {}, s1Kmh: null, csKmh: null };
const refs: RunPlanContext = { bounds: [140, 160], fcmax: 195, speedRefs: { VMA: 18 }, s1Kmh: 10, csKmh: 15 };

const time = (s: number, target?: PlanStepForLoad["target"], role = "work", notes?: string): PlanStepForLoad =>
  ({ type: "interval", role, duration: { kind: "time", value: s }, target: target ?? { kind: "none" }, notes });
const dist = (m: number, role = "work"): PlanStepForLoad =>
  ({ type: "interval", role, duration: { kind: "distance", value: m }, target: { kind: "none" } });
const pace = (sPerKm: number) => ({ kind: "pace", min_s_per_unit: sPerKm, max_s_per_unit: sPerKm, unit: "min_per_km" });
const lap: PlanStepForLoad = { type: "interval", role: "work", duration: { kind: "lap_button" } };

describe("plannedStepsKm · km exacts", () => {
  it("prend la distance indiquée", () => {
    expect(plannedStepsKm([dist(5000)], noRefs)).toEqual({ km: 5, estimatedKm: 0, complete: true });
  });

  it("durée × allure : 30 min à 5:00/km = 6 km", () => {
    expect(plannedStepsKm([time(1800, pace(300))], noRefs)).toEqual({ km: 6, estimatedKm: 0, complete: true });
  });

  it("durée en % VMA avec la VMA de l'athlète : 10 min à 100 % de 18 km/h = 3 km", () => {
    const r = plannedStepsKm([time(600, { kind: "pace_test_pct", test_metric: "VMA", min: 100, max: 100 })], refs);
    expect(r?.km).toBeCloseTo(3, 5);
    expect(r?.estimatedKm).toBe(0);
  });

  it("zone FC → vitesse de sa zone (Z2 = S1) : 60 min en zone 3/5 à S1 10 km/h = 10 km", () => {
    const r = plannedStepsKm([time(3600, { kind: "hr_zone", zone: 3 })], refs);
    expect(r?.km).toBeCloseTo(10, 5);
    expect(r?.estimatedKm).toBe(0);
  });

  it("répétitions et récup entre les répétitions (rep − 1 fois)", () => {
    const steps: PlanStepForLoad[] = [
      { type: "group", repeat: 10, children: [dist(400)], rest_between: dist(200, "recovery") },
    ];
    expect(plannedStepsKm(steps, noRefs)).toEqual({ km: 5.8, estimatedKm: 0, complete: true });
  });

  it("repos = 0 km, échauffement sans cible = vitesse de la zone 1 (VC connue)", () => {
    const r = plannedStepsKm([time(600, undefined, "warmup"), time(120, undefined, "rest")], refs);
    expect(r?.km).toBeCloseTo(1.5, 5); // 10 min à 9 km/h
    expect(r?.estimatedKm).toBe(0);
  });

  it("bouton tour : sans allure ; exercices sans distance ignorés ; liste vide → null", () => {
    expect(plannedStepsKm([dist(2000), lap], noRefs)).toEqual({ km: 2, estimatedKm: 0, complete: false });
    expect(plannedStepsKm([{ type: "exercise", duration: { kind: "time", value: 60 } }], noRefs)).toBeNull();
    expect(plannedStepsKm([], noRefs)).toBeNull();
  });
});

describe("plannedStepsKm · km estimés depuis l'intensité", () => {
  it("15 min sans cible avec « RPE 2-3 » en note → zone 2 (coureur loisir 10,5 km/h)", () => {
    const r = plannedStepsKm([time(900, undefined, "work", "RPE 2-3, tranquille")], noRefs);
    expect(r?.km).toBeCloseTo(2.625, 5);
    expect(r?.estimatedKm).toBeCloseTo(2.625, 5);
    expect(r?.complete).toBe(true);
  });

  it("RPE → zone 2 de l'athlète quand elle est connue (90-100 % de S1 10 km/h → 9,5 km/h)", () => {
    const r = plannedStepsKm([time(900, undefined, "work", "RPE 2-3")], refs);
    expect(r?.km).toBeCloseTo(2.375, 5);
  });

  it("allure fixée par le coach prioritaire", () => {
    const r = plannedStepsKm([time(3600, { kind: "text", value: "footing" })], {
      ...noRefs,
      paces: [{ key: "z2", label: "Zone 2", short: "zone 2", refName: "Allure Z2", minKmh: 12, maxKmh: 12, source: "coach", rule: "fixée par le coach" }],
    });
    expect(r?.km).toBeCloseTo(12, 5);
  });

  it("consigne du groupe (RPE 8) → VO2max pour ses blocs sans cible", () => {
    const steps: PlanStepForLoad[] = [{ type: "group", repeat: 4, instructions: "RPE 8", children: [time(180)] }];
    expect(plannedStepsKm(steps, noRefs)?.km).toBeCloseTo(3, 5); // 12 min à 15 km/h
  });

  it("zone FC sans vitesse critique → allure de la zone, estimée", () => {
    const r = plannedStepsKm([time(3600, { kind: "hr_zone", zone: 2 })], noRefs);
    expect(r).toEqual({ km: 10.5, estimatedKm: 10.5, complete: true });
  });

  it("% VMA sans VMA connue → VMA par défaut 16 km/h, estimé", () => {
    const r = plannedStepsKm([time(600, { kind: "pace_test_pct", test_metric: "VMA", min: 100, max: 100 })], noRefs);
    expect(r?.estimatedKm).toBeCloseTo(16 / 6, 5);
  });

  it("aucun indice : type de séance (seuil → SV1 11 km/h), sinon zone 2 ; échauffement → EF", () => {
    expect(plannedStepsKm([time(3600)], noRefs, "seuil")?.km).toBeCloseTo(11, 5);
    expect(plannedStepsKm([time(3600)], noRefs, null)?.km).toBeCloseTo(10.5, 5);
    expect(plannedStepsKm([time(3600, undefined, "warmup")], noRefs, "seuil")?.km).toBeCloseTo(9.5, 5);
  });
});

describe("lecture de l'intensité", () => {
  it("rpeInText : fourchette, valeur seule, virgule, rien", () => {
    expect(rpeInText("RPE 2-3")).toBe(2.5);
    expect(rpeInText("tranquille, rpe : 6")).toBe(6);
    expect(rpeInText("RPE 4 à 5")).toBe(4.5);
    expect(rpeInText("RPE 6,5")).toBe(6.5);
    expect(rpeInText("footing")).toBeNull();
  });
  it("paceOfRpe : RPE 2-3 → zone 2", () => {
    expect(paceOfRpe(1)).toBe("ef");
    expect(paceOfRpe(2.5)).toBe("z2");
    expect(paceOfRpe(5)).toBe("tempo");
    expect(paceOfRpe(8.5)).toBe("vo2max");
    expect(paceOfRpe(10)).toBe("vma");
  });
  it("paceOfText : premier mot reconnu, accents ignorés", () => {
    expect(paceOfText("Footing tranquille")).toBe("z2");
    expect(paceOfText("Récup trottinée")).toBe("ef");
    expect(paceOfText("Allure seuil 1")).toBe("sv1");
    expect(paceOfText("Tempo puis VMA")).toBe("tempo");
    expect(paceOfText("au feeling")).toBeNull();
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

  it("somme la semaine, part estimée signalée par « ≈ »", () => {
    const runs = plannedRuns([
      row("a", "2026-11-23", [time(1800, pace(300))]),              // 6 km
      row("b", "2026-11-25", [dist(10000)]),                         // 10 km
      row("c", "2026-11-27", [time(2400)]),                          // footing sans cible : 7 km estimés
      row("d", "2026-11-28", [dist(8000)], { modality: "velo" }),    // hors course
      row("e", "2026-12-01", [dist(12000)]),                         // semaine suivante
    ], noRefs);
    const s = plannedKmBetween(runs, "2026-11-23", "2026-11-29");
    expect(s).toEqual({ km: 23, estimatedKm: 7, sessions: 3, missing: 0 });
    expect(plannedKmText(s)).toEqual({ total: "≈ 23 km prévus", note: null });
  });

  it("tout chiffré : pas de « ≈ » ; bouton tour : « dont 1 séance sans allure »", () => {
    const runs = plannedRuns([row("a", "2026-11-23", [dist(5000)]), row("b", "2026-11-24", [dist(3000), lap])], noRefs);
    expect(plannedKmText(plannedKmBetween(runs, "2026-11-23", "2026-11-29")))
      .toEqual({ total: "8 km prévus", note: "dont 1 séance sans allure" });
  });

  it("séance sans étapes : repli sur la distance totale, sinon sans allure", () => {
    const runs = plannedRuns([row("a", "2026-11-23", null, { totalDistanceM: 4500 }), row("b", "2026-11-24", null)], noRefs);
    expect(plannedKmBetween(runs, "2026-11-23", "2026-11-29")).toEqual({ km: 4.5, estimatedKm: 0, sessions: 2, missing: 1 });
  });

  it("rien de chiffrable → « — », aucune séance → rien à afficher", () => {
    const runs = plannedRuns([row("a", "2026-11-23", [lap]), row("b", "2026-11-24", [lap])], noRefs);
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
  it("zone FC ou bloc sans cible : VC ; bpm : VC et bornes", () => {
    expect(runPlanNeeds([row([time(600, { kind: "hr_zone", zone: 2 })])])).toEqual({ speeds: true, bounds: false });
    expect(runPlanNeeds([row([time(600, { kind: "hr_bpm", min: 140, max: 150 })])])).toEqual({ speeds: true, bounds: true });
    expect(runPlanNeeds([row([time(600)])])).toEqual({ speeds: true, bounds: false });
  });
});

describe("plannedStepsKm · zone d'allure (« SV2 »)", () => {
  it("allure de l'athlète : 60 min en SV2 avec VC 15 km/h = 15 km, exacts", () => {
    const r = plannedStepsKm([time(3600, { kind: "pace_zone", zone: "sv2" })], refs);
    expect(r?.km).toBeCloseTo(15, 5);
    expect(r?.estimatedKm).toBe(0);
  });

  it("sans VMA ni VC : allure de la zone d'un coureur loisir, estimée", () => {
    const r = plannedStepsKm([time(3600, { kind: "pace_zone", zone: "z2" })], noRefs);
    expect(r).toEqual({ km: 10.5, estimatedKm: 10.5, complete: true });
  });
});

describe("plannedStepsKm · séance mêlant temps et distance", () => {
  const paceRange = (fast: number, slow: number) => ({ kind: "pace", min_s_per_unit: fast, max_s_per_unit: slow, unit: "min_per_km" });
  const t = (s: number, fast: number, slow: number, role = "work"): PlanStepForLoad =>
    ({ type: "interval", role, duration: { kind: "time", value: s }, target: paceRange(fast, slow), equipment: "course" });

  it("footing en temps + lignes droites : chaque bloc en temps converti avec son allure", () => {
    // 20' à 5:00-5:20 + 4 × (100 m + 1' à 6:00) + 30' à 5:00-5:20.
    const r = plannedStepsKm([
      t(1200, 300, 320, "warmup"),
      { type: "group", role: "work", repeat: 4, children: [dist(100), t(60, 360, 360, "recovery")] },
      t(1800, 300, 320),
    ], noRefs)!;
    // Milieu de la fourchette d'allure : 5:10/km.
    const easy = 3600 / 310;
    expect(r.km).toBeCloseTo((50 / 60) * easy + 0.4 + 4 * (10 / 60), 2);
    expect(r.estimatedKm).toBe(0);
    expect(r.complete).toBe(true);
  });

  it("sortie longue : distances + répétitions en temps", () => {
    const r = plannedStepsKm([
      { type: "interval", role: "warmup", duration: { kind: "distance", value: 6000 }, target: paceRange(300, 300) },
      { type: "group", role: "work", repeat: 3, children: [t(180, 240, 240), t(240, 300, 300, "recovery")] },
      { type: "interval", role: "cooldown", duration: { kind: "distance", value: 7000 }, target: paceRange(300, 300) },
    ], noRefs)!;
    // 6 + 3 × (3' à 15 km/h + 4' à 12 km/h) + 7 = 6 + 3 × 1,55 + 7.
    expect(r.km).toBeCloseTo(17.65, 5);
  });

  it("blocs sur un autre équipement (vélo, rameur) : hors course ; que du vélo → 0 km", () => {
    const bike = (s: number): PlanStepForLoad => ({ ...time(s, { kind: "text", value: "250 W" }), equipment: "velo" });
    expect(plannedStepsKm([bike(1200), time(600, pace(300))], noRefs)!.km).toBeCloseTo(2, 5);
    expect(plannedStepsKm([bike(1200), { ...dist(2000), equipment: "rameur" }], noRefs)).toEqual({ km: 0, estimatedKm: 0, complete: true });
    expect(plannedRuns([{ id: "b", day: "2026-11-24", status: "planned", sessionKind: "footing", modality: null, intervals: [bike(1200)], totalDistanceM: 30000 }], noRefs)[0].km).toBe(0);
    expect(runPlanNeeds([{ id: "b", day: "2026-11-24", status: "planned", sessionKind: "footing", modality: null, intervals: [bike(1200)], totalDistanceM: null }])).toEqual({ speeds: false, bounds: false });
  });
});

describe("runPlanContextFromRefs", () => {
  it("VC retenue à la place de la référence brute, zones du profil, FCmax, allures nommées", () => {
    const ctx = runPlanContextFromRefs(
      { VMA: 18, VC: 14, FCmax: 190, FCzone_Z1_max: 130, FCzone_Z2_max: 145, FCzone_Z3_max: 160, FCzone_Z4_max: 175, Divers: 3 },
      { csKmh: 15, s1Kmh: 12.6 },
    );
    expect(ctx.speedRefs).toEqual({ VMA: 18, VC: 15 });
    expect(ctx.csKmh).toBe(15);
    expect(ctx.s1Kmh).toBe(12.6);
    expect(ctx.fcmax).toBe(190);
    expect(ctx.bounds).toEqual([131, 146, 161, 176]);
    expect(ctx.paces?.length).toBe(7);
  });

  it("bornes données (modèle de zones) prioritaires ; sans références : contexte vide", () => {
    expect(runPlanContextFromRefs({}, { bounds: [140, 160] }).bounds).toEqual([140, 160]);
    const empty = runPlanContextFromRefs(null);
    expect(empty).toMatchObject({ bounds: null, fcmax: null, speedRefs: {}, csKmh: null, s1Kmh: null });
  });

  it("même contexte → mêmes km (app et API)", () => {
    const steps = [time(1800, { kind: "pace_test_pct", test_metric: "VC", min: 80, max: 80 })];
    const ctx = runPlanContextFromRefs({ VC: 14 }, { csKmh: 15, s1Kmh: null });
    // 30 min à 80 % de la VC retenue (15) = 6 km.
    expect(plannedStepsKm(steps, ctx)!.km).toBeCloseTo(6, 5);
  });
});
