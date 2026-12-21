import { describe, expect, it } from "vitest";
import {
  csDomains, csHrContiguousBounds, csHrFiveZoneMaxes, csHrZones, csPctTable, csSpeedZones, enduranceAdvice,
  fcMaxForZones, reserveSpeedKmh, testHrMax,
} from "../csZones";

describe("zones de vitesse", () => {
  const z = csSpeedZones(15)!;
  it("6 zones de 60 % à plus de 103 % de la VC", () => {
    expect(z.map((x) => x.key)).toEqual(["z1", "z2", "tempo", "seuilBas", "seuilHaut", "vo2max"]);
    expect(z[0].loKmh).toBeCloseTo(9, 6);
    expect(z[0].hiKmh).toBeCloseTo(11.25, 6);
    expect(z[3].loKmh).toBeCloseTo(13.5, 6);
    expect(z[4].hiKmh).toBeCloseTo(15.45, 6);
    expect(z[5].hiKmh).toBeNull();
    expect(z[5].fastPaceS).toBeNull();
    expect(z[5].loKmh).toBeCloseTo(15.45, 6);
  });
  it("allure lente à la borne basse, rapide à la haute (s/km)", () => {
    expect(z[3].slowPaceS).toBeCloseTo(3600 / 13.5, 6);
    expect(z[3].fastPaceS!).toBeLessThan(z[3].slowPaceS);
  });
  it("zones contiguës", () => {
    for (let i = 0; i < z.length - 1; i++) expect(z[i].hiKmh).toBeCloseTo(z[i + 1].loKmh, 9);
  });
  it("VC absente : null", () => {
    expect(csSpeedZones(0)).toBeNull();
    expect(csDomains(NaN)).toBeNull();
  });
});

describe("domaines", () => {
  it("modéré < 85 %, élevé 85–95 %, sévère > 95 %", () => {
    const d = csDomains(14)!;
    expect(d.map((x) => x.key)).toEqual(["moderate", "heavy", "severe"]);
    expect(d[0].hiKmh).toBeCloseTo(11.9, 6);
    expect(d[1].loKmh).toBeCloseTo(11.9, 6);
    expect(d[1].hiKmh).toBeCloseTo(13.3, 6);
    expect(d[2].loKmh).toBeCloseTo(13.3, 6);
    expect(d[2].hiKmh).toBeNull();
  });
});

describe("conseil selon le facteur d'endurance", () => {
  it("< 0,90 : intervalles longs sous la VC", () => {
    const a = enduranceAdvice(0.87, 14)!;
    expect(a.kind).toBe("fraction");
    expect(a.sessions.map((s) => s.label)).toEqual(["6 × 1 000 m", "3 × 3 000 m"]);
    expect(a.sessions[0].loKmh).toBeCloseTo(13.3, 6);
    expect(a.sessions[0].hiKmh).toBeCloseTo(13.72, 6);
  });
  it("0,90 pile et plus : intervalles courts au-dessus", () => {
    for (const e of [0.9, 0.95]) {
      const a = enduranceAdvice(e, 14)!;
      expect(a.kind).toBe("vitesse");
      expect(a.sessions[0].label).toBe("10 × 400 m");
      expect(a.sessions[0].loKmh).toBeCloseTo(14.28, 6);
    }
  });
  it("sans donnée : null", () => {
    expect(enduranceAdvice(NaN, 14)).toBeNull();
    expect(enduranceAdvice(0.9, 0)).toBeNull();
  });
});

describe("table % VC", () => {
  it("80 à 110 % par pas de 5 : 7 lignes", () => {
    const t = csPctTable(15);
    expect(t.map((r) => r.pct)).toEqual([80, 85, 90, 95, 100, 105, 110]);
    expect(t[4]).toMatchObject({ kmh: 15 });
    expect(t[4].paceS).toBeCloseTo(240, 6);
    expect(csPctTable(0)).toEqual([]);
  });
});

describe("FC max et zones FC", () => {
  it("la plus haute entre tests et profil, avec l'origine", () => {
    expect(fcMaxForZones(190, 185)).toEqual({ value: 190, from: "tests" });
    expect(fcMaxForZones(180, 185)).toEqual({ value: 185, from: "profil" });
    expect(fcMaxForZones(185, 185)).toEqual({ value: 185, from: "egal" });
    expect(fcMaxForZones(null, 185)).toEqual({ value: 185, from: "profil" });
    expect(fcMaxForZones(190, undefined)).toEqual({ value: 190, from: "tests" });
    expect(fcMaxForZones(null, null)).toBeNull();
  });
  it("FC max des tests : seulement les efforts retenus", () => {
    expect(testHrMax([{ used: true, hrMax: 180 }, { used: true, hrMax: 188 }, { used: false, hrMax: 199 }, { used: true, hrMax: null }])).toBe(188);
    expect(testHrMax([{ used: false, hrMax: 199 }])).toBeNull();
  });
  it("zones de la méthode en bpm (avec chevauchement)", () => {
    const z = csHrZones(200)!;
    expect(z.map((x) => [x.loBpm, x.hiBpm])).toEqual([[100, 130], [130, 160], [150, 170], [168, 188], [188, 200]]);
    expect(csHrZones(0)).toBeNull();
  });
  it("bornes contiguës : coupées au milieu des recouvrements", () => {
    expect(csHrContiguousBounds(200)).toEqual([130, 155, 169, 188]);
    expect(csHrFiveZoneMaxes(200)).toEqual([129, 154, 168, 187, 200]);
    expect(csHrContiguousBounds(0)).toBeNull();
  });
});

describe("vitesse de réserve", () => {
  it("Vmax − VC, ou rien", () => {
    expect(reserveSpeedKmh(24, 15)).toBe(9);
    expect(reserveSpeedKmh(null, 15)).toBeNull();
    expect(reserveSpeedKmh(14, 15)).toBeNull();
  });
});
