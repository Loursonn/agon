import { describe, expect, it } from "vitest";
import { csProfile, distanceFromPace, includedEfforts, s1FactorForE, vmaFromSixMinutes, type CsEffort } from "../csProfile";

const eff = (id: string, day: string, durationS: number, distanceM: number, included: boolean | null = null): CsEffort =>
  ({ resultId: id, day, durationS, distanceM, included });

describe("csProfile", () => {
  it("3', 6', 12' : VC, D′, facteur d'endurance, seuil 1", () => {
    const p = csProfile([eff("a", "2026-12-08", 180, 900), eff("b", "2026-12-08", 720, 3000), eff("c", "2026-12-12", 360, 1650)]);
    expect(p?.csKmh).toBeCloseTo(13.9286, 3);
    expect(p?.dprimeM).toBeCloseTo(225, 3);
    expect(p?.e).toBeCloseTo(0.8685, 3);
    expect(p?.s1Factor).toBe(0.82);
    expect(p?.s1Kmh).toBeCloseTo(13.9286 * 0.82, 3);
    expect(p?.n).toBe(3);
    expect(p?.day).toBe("2026-12-12");
  });

  it("une seule durée : pas de profil", () => {
    expect(csProfile([eff("a", "2026-12-08", 360, 1650), eff("b", "2026-11-01", 360, 1600)])).toBeNull();
  });

  it("par défaut, le plus récent de chaque durée ; le choix du coach l'emporte", () => {
    const old6 = eff("old6", "2026-10-01", 360, 1500);
    const new6 = eff("new6", "2026-12-12", 360, 1650);
    const e12 = eff("e12", "2026-12-08", 720, 3000);
    expect(includedEfforts([old6, new6, e12]).map((e) => e.resultId)).toEqual(["new6", "e12"]);
    const p = csProfile([{ ...old6, included: true }, { ...new6, included: false }, e12]);
    expect(p?.n).toBe(2);
    expect(p?.csKmh).toBeCloseTo(((3000 - 1500) / 360) * 3.6, 6);
  });

  it("seuil 1 selon E : 0,82 / 0,84 / 0,85", () => {
    expect(s1FactorForE(0.85)).toBe(0.82);
    expect(s1FactorForE(0.9)).toBe(0.84);
    expect(s1FactorForE(0.93)).toBe(0.84);
    expect(s1FactorForE(0.95)).toBe(0.85);
  });

  it("allure → distance, 6 min → VMA", () => {
    expect(distanceFromPace(360, 218)).toBe(1651);
    expect(distanceFromPace(360, 0)).toBeNull();
    expect(vmaFromSixMinutes(1650)).toBe(16.5);
  });
});
