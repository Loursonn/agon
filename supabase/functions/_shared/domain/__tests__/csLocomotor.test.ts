import { describe, expect, it } from "vitest";
import { csCurve, hrThresholdFromAverages, locomotorProfile, vmaxFrom100m } from "../csLocomotor";
import { csProfile, includedEfforts, type CsEffort } from "../csProfile";

describe("profil locomoteur", () => {
  it("mêmes profils et orientations que le calculateur de référence", () => {
    const cases: [number, number, boolean, string, RegExp][] = [
      [0.85, 30, false, "complet", /^HIIT long \+ HIIT court$/],
      [0.85, 24, false, "endurance", /côtes/],
      [0.75, 24, false, "moyen", /^HIIT court \+ HIIT long$/],
      [0.75, 30, false, "vitesse", /seuil/],
      [0.75, 24, true, "moyen", /sprint/],
      [0.75, 30, true, "vitesse", /^HIIT long \+ HIIT court$/],
      [0.91, 30, true, "complet", /rappels de sprint/],
      [0.91, 24, true, "endurance", /Sprints répétés/],
    ];
    for (const [e, vmax, inter, kind, reco] of cases) {
      const p = locomotorProfile(e, vmax, inter);
      expect(p?.kind).toBe(kind);
      expect(p?.recommendation).toMatch(reco);
    }
  });
  it("27,5 km/h : rapide en sport linéaire, pas en sport intermittent", () => {
    expect(locomotorProfile(0.8, 27.5, false)?.kind).toBe("vitesse");
    expect(locomotorProfile(0.8, 27.5, true)?.kind).toBe("moyen");
  });
  it("sans Vmax : rien", () => expect(locomotorProfile(0.9, null)).toBeNull());
});

describe("Vmax depuis un 100 m", () => {
  it("cale sur les deux points de référence", () => {
    expect(vmaxFrom100m(12)).toBeCloseTo(34.5, 1);
    expect(vmaxFrom100m(15)).toBeCloseTo(27.3, 1);
  });
  it("temps absent ou impossible : rien", () => {
    for (const t of [null, undefined, 0, 8, 45, NaN]) expect(vmaxFrom100m(t)).toBeNull();
  });
});

describe("FC au seuil depuis les FC moyennes", () => {
  it("pente des battements × 0,98", () => {
    // 3 min à 180, 12 min à 170 : (2040 − 540) / 9 × 0,98
    expect(hrThresholdFromAverages([{ durationS: 180, hrAvg: 180 }, { durationS: 720, hrAvg: 170 }])).toBe(163);
  });
  it("une seule FC, durées trop proches ou résultat au-dessus de la FC max : rien", () => {
    expect(hrThresholdFromAverages([{ durationS: 180, hrAvg: 180 }, { durationS: 720, hrAvg: null }])).toBeNull();
    expect(hrThresholdFromAverages([{ durationS: 360, hrAvg: 180 }, { durationS: 400, hrAvg: 178 }])).toBeNull();
    expect(hrThresholdFromAverages([{ durationS: 180, hrAvg: 160 }, { durationS: 720, hrAvg: 190 }], 192)).toBeNull();
  });
});

describe("efforts à la distance et courbe", () => {
  const eff = (id: string, day: string, durationS: number, distanceM: number, fixed: number | null = null): CsEffort =>
    ({ resultId: id, day, durationS, distanceM, fixedDistanceM: fixed, included: null });

  it("deux 1 000 m de temps différents : un seul retenu, le plus récent", () => {
    const list = [eff("a", "2026-12-01", 215, 1000, 1000), eff("b", "2026-12-08", 200, 1000, 1000), eff("c", "2026-12-10", 360, 1750)];
    expect(includedEfforts(list).map((e) => e.resultId)).toEqual(["b", "c"]);
    expect(csProfile(list)?.csKmh).toBeCloseTo((750 / 160) * 3.6, 6);
  });
  it("durées trop proches : pas de VC", () => {
    expect(csProfile([eff("a", "2026-12-08", 200, 1000, 1000), eff("b", "2026-12-08", 215, 1050)])).toBeNull();
  });
  it("la courbe passe par les efforts (deux points = ajustement exact)", () => {
    const p = csProfile([eff("a", "2026-12-08", 180, 900), eff("b", "2026-12-08", 720, 3000)])!;
    const curve = csCurve(p, 180, 720, 2);
    expect(curve.map((c) => c.t)).toEqual([180, 720]);
    for (const [i, v] of [18, 15].entries()) {
      expect(curve[i].csModel).toBeCloseTo(v, 6);
      expect(curve[i].powerLaw).toBeCloseTo(v, 6);
    }
  });
});
