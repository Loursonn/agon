/**
 * Zones d'allure dans l'API coach (chantier zones d'allure, 14/12/2026).
 *
 * Ce qui est vérifié :
 *  - l'assistant écrit une cible `pace_zone` (« SV2 ») ou `pace_test_pct`
 *    (% VMA / VC) à la création comme dans `update_energy_session`, avec la
 *    même forme que l'éditeur, et une zone inconnue est refusée en nommant
 *    le champ ;
 *  - les références de l'athlète sont lues comme dans l'app : VC retenue (la
 *    plus récente, test ou profil), seuil 1 du test ;
 *  - `/summary` donne les allures de l'athlète et, sous chaque séance, ses
 *    cibles d'allure avec l'allure calculée ; sans VMA ni VC, jamais
 *    d'allure inventée.
 */
import { describe, expect, it } from "vitest";
import { parseEnergyPatch, parseEnergySession } from "../coachApiEnergy";
import { athletePaces, paceRefsFrom, paceTargetsOf } from "../coachApiPaces";
import { buildSummary, type SummaryInput } from "../coachApiRead";
import { S1_REF_KEY } from "../domain/namedPaces";

let n = 0;
const newId = () => `id-${++n}`;

const seuil = (target: unknown) => ({
  name: "Seuil 3 × 2 km",
  session_kind: "seuil",
  intervals: [
    { type: "interval", role: "warmup", duration: { kind: "time", value: 900 }, target: { kind: "pace_zone", zone: "ef" } },
    {
      type: "group", repeat: 3, children: [
        { type: "interval", role: "work", duration: { kind: "distance", value: 2000 }, target },
        { type: "interval", role: "recovery", duration: { kind: "time", value: 120 }, target: { kind: "pace_zone", zone: "ef" } },
      ],
    },
  ],
});

const errorOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("aucune erreur");
};

describe("cibles d'allure écrites par l'assistant", () => {
  it("accepte une zone d'allure, telle que l'éditeur l'enregistre", () => {
    const s = parseEnergySession(seuil({ kind: "pace_zone", zone: "sv2" }), "ops[0]", newId);
    const g = s.intervals[1];
    expect(s.intervals[0]).toMatchObject({ target: { kind: "pace_zone", zone: "ef" } });
    expect(g.type === "group" && g.children[0]).toMatchObject({ target: { kind: "pace_zone", zone: "sv2" } });
  });

  it("accepte les 7 zones et le % VMA / VC", () => {
    for (const zone of ["ef", "z2", "sv1", "tempo", "sv2", "vo2max", "vma"]) {
      expect(() => parseEnergySession(seuil({ kind: "pace_zone", zone }), "ops[0]", newId)).not.toThrow();
    }
    const vc = parseEnergySession(seuil({ kind: "pace_test_pct", test_metric: "VC", min: 95, max: 95 }), "ops[0]", newId);
    const g = vc.intervals[1];
    expect(g.type === "group" && g.children[0].type === "interval" && g.children[0].target)
      .toEqual({ kind: "pace_test_pct", test_metric: "VC", min: 95, max: 95 });
  });

  it("refuse une zone inconnue ou un champ en trop, en nommant le champ", () => {
    expect(errorOf(() => parseEnergySession(seuil({ kind: "pace_zone", zone: "sv3" }), "ops[0]", newId)))
      .toContain("ops[0].intervals[1].children[0].target.zone");
    expect(errorOf(() => parseEnergySession(seuil({ kind: "pace_zone", zone: "sv2", min: 90 }), "ops[0]", newId)))
      .toContain("ops[0].intervals[1].children[0].target");
    expect(errorOf(() => parseEnergySession(seuil({ kind: "pace_zone" }), "ops[0]", newId)))
      .toContain("target.zone");
  });

  it("modifie une séance posée avec une zone d'allure (update_energy_session)", () => {
    const p = parseEnergyPatch({ intervals: seuil({ kind: "pace_zone", zone: "tempo" }).intervals }, "ops[0]", newId);
    const g = p.intervals![1];
    expect(g.type === "group" && g.children[0]).toMatchObject({ target: { kind: "pace_zone", zone: "tempo" } });
    expect(errorOf(() => parseEnergyPatch({ intervals: seuil({ kind: "pace_zone", zone: "SV2" }).intervals }, "ops[0]", newId)))
      .toContain("target.zone");
  });
});

describe("références de course de l'athlète", () => {
  const rows = [
    { metric_name: "VMA", value: 18, date: "2026-10-01" },
    { metric_name: "VC", value: "14.5", date: "2026-09-01" },
  ];
  const analyses = [{ date: "2026-11-01", running: { cs_kmh: 15, s1_kmh: 12.6 } }];

  it("VC retenue : la plus récente (test ou profil), avec le seuil 1 du test", () => {
    expect(paceRefsFrom(rows, analyses, "2026-12-14")).toEqual({ VMA: 18, VC: 15, [S1_REF_KEY]: 12.6 });
  });

  it("une source datée après le jour ne compte pas ; VC du profil seule : seuil 1 = VC × 0,84", () => {
    const r = paceRefsFrom(rows, analyses, "2026-10-15");
    expect(r.VC).toBe(14.5);
    expect(r[S1_REF_KEY]).toBeCloseTo(14.5 * 0.84);
  });

  it("allures de l'athlète, de l'EF à la VMA", () => {
    const paces = athletePaces(paceRefsFrom(rows, analyses, "2026-12-14"));
    expect(paces.map((p) => p.zone)).toEqual(["ef", "z2", "sv1", "tempo", "sv2", "vo2max", "vma"]);
    expect(paces.find((p) => p.zone === "sv2")).toEqual({
      zone: "sv2", nom: "SV2", allure_min_km: "4:05–3:55", vitesse_kmh: { min: 14.7, max: 15.3 }, regle: "98–102 % VC",
    });
    expect(paces[0]).toMatchObject({ nom: "Endurance fondamentale", allure_min_km: "5:57–5:17" });
  });

  it("une allure fixée par le coach a une seule valeur", () => {
    const paces = athletePaces({ VMA: 18, "Allure SV2": 15 });
    expect(paces.find((p) => p.zone === "sv2")).toMatchObject({ allure_min_km: "4:00", regle: "fixée par le coach" });
  });

  it("sans VMA ni VC : aucune allure", () => {
    expect(athletePaces({})).toEqual([]);
  });
});

describe("cibles d'allure d'une séance", () => {
  const refs = { VMA: 18, VC: 15, [S1_REF_KEY]: 12.6 };
  const steps = [
    ...seuil({ kind: "pace_zone", zone: "sv2" }).intervals,
    { type: "interval", role: "work", duration: { kind: "time", value: 60 }, target: { kind: "pace_test_pct", test_metric: "VMA", min: 90, max: 95 } },
    { type: "interval", role: "work", duration: { kind: "time", value: 60 }, target: { kind: "hr_zone", zone: 4 } },
  ];

  it("une fois chacune, dans l'ordre, avec l'allure de l'athlète", () => {
    expect(paceTargetsOf(steps, refs)).toEqual([
      { cible: { kind: "pace_zone", zone: "ef" }, libelle: "Endurance fondamentale", allure_min_km: "5:57–5:17", vitesse_kmh: { min: 10.1, max: 11.3 } },
      { cible: { kind: "pace_zone", zone: "sv2" }, libelle: "SV2", allure_min_km: "4:05–3:55", vitesse_kmh: { min: 14.7, max: 15.3 } },
      { cible: { kind: "pace_test_pct", test_metric: "VMA", min: 90, max: 95 }, libelle: "90–95 % VMA", allure_min_km: "3:42–3:31", vitesse_kmh: { min: 16.2, max: 17.1 } },
    ]);
  });

  it("% VC sans VC : estimée depuis la VMA (VC ≈ 0,85 × VMA) et signalée ; sans VMA, rien", () => {
    const vc = [{ type: "interval", role: "work", duration: { kind: "time", value: 60 }, target: { kind: "pace_test_pct", test_metric: "VC", min: 90, max: 90 } }];
    // 18 × 0,85 × 0,9 = 13,77 km/h
    expect(paceTargetsOf(vc, { VMA: 18 })).toEqual([
      { cible: { kind: "pace_test_pct", test_metric: "VC", min: 90, max: 90 }, libelle: "90 % VC (VC estimée depuis la VMA)", allure_min_km: "4:21", vitesse_kmh: { min: 13.8, max: 13.8 }, estimee: true },
    ]);
    expect(paceTargetsOf(vc, { VMA: 18, VC: 15 })[0]).toMatchObject({ libelle: "90 % VC", allure_min_km: "4:27" });
    expect(paceTargetsOf(vc, { VMA: 18, VC: 15 })[0]).not.toHaveProperty("estimee");
    expect(paceTargetsOf(vc, {})[0]).toMatchObject({ allure_min_km: null, vitesse_kmh: null });
  });

  it("sans références (séance de banque) : la cible seule", () => {
    expect(paceTargetsOf(steps, null).map((t) => [t.libelle, t.allure_min_km])).toEqual([
      ["Endurance fondamentale", null], ["SV2", null], ["90–95 % VMA", null],
    ]);
  });

  it("ignore les étapes illisibles", () => {
    expect(paceTargetsOf(null, refs)).toEqual([]);
    expect(paceTargetsOf([{ type: "interval", target: { kind: "pace_zone", zone: "x" } }, null], refs)).toEqual([]);
  });
});

describe("/summary — allures et cibles", () => {
  const base: SummaryInput = {
    athlete: { id: "a1", first_name: "Léa", full_name: "Léa Démo" },
    from: "2026-12-01",
    to: "2026-12-14",
    today: "2026-12-01",
    appData: {},
    health: { wellness: {}, weights: [], targetKg: null } as unknown as SummaryInput["health"],
    prog: [],
    workoutLogs: [],
    prs: [],
    activities: [],
    dailies: [],
    energyLogs: [{
      energy_session_id: "es1", scheduled_date: "2026-12-10", status: "planned", rpe_score: null, actual_duration_min: null, distance_km: null,
      energy_sessions: {
        name: "Seuil", session_kind: "seuil", total_duration_s: 2400, total_distance_m: 6000,
        intervals: seuil({ kind: "pace_zone", zone: "sv2" }).intervals,
      },
    }],
  };

  it("avec les références : allures de l'athlète et allure sous chaque cible", () => {
    const s = buildSummary({ ...base, paceRefs: { VMA: 18, VC: 15, [S1_REF_KEY]: 12.6 } }) as Record<string, unknown>;
    expect((s.allures as unknown[]).length).toBe(7);
    const e = (s.seances_energie as Array<Record<string, unknown>>)[0];
    expect(e.cibles_allure).toEqual([
      expect.objectContaining({ libelle: "Endurance fondamentale" }),
      { cible: { kind: "pace_zone", zone: "sv2" }, libelle: "SV2", allure_min_km: "4:05–3:55", vitesse_kmh: { min: 14.7, max: 15.3 } },
    ]);
  });

  it("athlète sans VMA ni VC : la cible sans allure, liste d'allures vide", () => {
    const s = buildSummary({ ...base, paceRefs: {} }) as Record<string, unknown>;
    expect(s.allures).toEqual([]);
    const e = (s.seances_energie as Array<Record<string, unknown>>)[0];
    expect((e.cibles_allure as Array<{ allure_min_km: unknown }>)[1]).toMatchObject({ libelle: "SV2", allure_min_km: null, vitesse_kmh: null });
  });

  it("séance sans cible d'allure : pas de champ cibles_allure", () => {
    const s = buildSummary({ ...base, energyLogs: [{ ...base.energyLogs![0], energy_sessions: { ...base.energyLogs![0].energy_sessions!, intervals: [] } }] });
    expect(s.seances_energie[0]).not.toHaveProperty("cibles_allure");
    expect(s).not.toHaveProperty("allures");
  });
});
