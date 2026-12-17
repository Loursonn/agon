import { describe, expect, it } from "vitest";
import { namedPaceInputsFromRefs, namedPaceOfSpeed, namedPaces, NAMED_PACE_REF_NAMES } from "../namedPaces";

const byKey = (inp: Parameters<typeof namedPaces>[0]) => Object.fromEntries(namedPaces(inp).map((p) => [p.key, p]));

describe("namedPaces", () => {
  it("ancre EF → SV2 sur seuil 1 et VC, VO2max et sprint sur la VMA", () => {
    const p = byKey({ vmaKmh: 17, csKmh: 15, s1Kmh: 12.6 });
    expect(Object.keys(p)).toEqual(["ef", "z2", "sv1", "tempo", "sv2", "vo2max", "vma"]);
    expect(p.ef.minKmh).toBeCloseTo(10.08);
    expect(p.ef.maxKmh).toBeCloseTo(11.34);
    expect(p.z2.maxKmh).toBeCloseTo(12.6);
    expect(p.sv1.minKmh).toBeCloseTo(12.348);
    expect(p.tempo.minKmh).toBeCloseTo(13.2);
    expect(p.tempo.maxKmh).toBeCloseTo(14.4);
    expect(p.sv2.maxKmh).toBeCloseTo(15.3);
    expect(p.vo2max.minKmh).toBeCloseTo(16.15);
    expect(p.vma.maxKmh).toBeCloseTo(18.7);
    expect(p.ef.source).toBe("seuils");
    expect(p.vma.source).toBe("vma");
  });

  it("seuil 1 inconnu : VC × 0,84", () => {
    const p = byKey({ csKmh: 15 });
    expect(p.z2.maxKmh).toBeCloseTo(12.6);
    // Sans VMA : ni VO2max ni sprint.
    expect(p.vo2max).toBeUndefined();
    expect(p.vma).toBeUndefined();
  });

  it("sans VC : repli en % VMA", () => {
    const p = byKey({ vmaKmh: 20 });
    expect(p.ef.minKmh).toBeCloseTo(12);
    expect(p.sv2.maxKmh).toBeCloseTo(18.4);
    expect(p.sv1.rule).toBe("75–80 % VMA");
    expect(p.sv1.source).toBe("vma");
  });

  it("rien sans VMA ni VC", () => {
    expect(namedPaces({})).toEqual([]);
  });

  it("une allure fixée par le coach remplace le calcul", () => {
    const p = byKey({ vmaKmh: 17, csKmh: 15, overrides: { sv1: 12.9, ef: null } });
    expect(p.sv1).toMatchObject({ minKmh: 12.9, maxKmh: 12.9, source: "coach" });
    expect(p.ef.source).toBe("seuils");
  });

  it("une allure fixée existe même sans référence", () => {
    expect(namedPaces({ overrides: { tempo: 14 } }).map((p) => p.key)).toEqual(["tempo"]);
  });
});

describe("namedPaceInputsFromRefs", () => {
  it("lit VMA, VC et les allures fixées", () => {
    const inp = namedPaceInputsFromRefs({ VMA: 17, VC: 15, "Allure SV2": 15.5, FCmax: 190 });
    expect(inp).toMatchObject({ vmaKmh: 17, csKmh: 15, s1Kmh: null, overrides: { sv2: 15.5 } });
  });

  it("la VC retenue (test) passe avant celle des références", () => {
    expect(namedPaceInputsFromRefs({ VC: 15 }, { csKmh: 14.2, s1Kmh: 12 })).toMatchObject({ csKmh: 14.2, s1Kmh: 12 });
  });

  it("7 noms de référence", () => {
    expect(NAMED_PACE_REF_NAMES.size).toBe(7);
    expect(NAMED_PACE_REF_NAMES.has("Allure SV1")).toBe(true);
  });
});

describe("namedPaceOfSpeed", () => {
  const paces = namedPaces({ vmaKmh: 17, csKmh: 15, s1Kmh: 12.6 });
  const name = (kmh: number) => namedPaceOfSpeed(kmh, paces)?.key ?? null;

  it("nomme une vitesse dans une fourchette", () => {
    expect(name(10.5)).toBe("ef");
    expect(name(13.8)).toBe("tempo");
    expect(name(15)).toBe("sv2");
    expect(name(16.6)).toBe("vo2max");
    expect(name(18)).toBe("vma");
  });

  it("chevauchement zone 2 / SV1 : le milieu le plus proche", () => {
    expect(name(12.5)).toBe("sv1");
    expect(name(11.6)).toBe("z2");
  });

  it("entre deux fourchettes : la plus proche à moins de 3 %", () => {
    // SV2 finit à 15,3, VO2max commence à 16,15.
    expect(name(15.5)).toBe("sv2");
    expect(name(16)).toBe("vo2max");
  });

  it("trop loin de tout : null", () => {
    expect(name(7)).toBeNull();
    expect(name(25)).toBeNull();
    expect(namedPaceOfSpeed(null, paces)).toBeNull();
    expect(namedPaceOfSpeed(12, [])).toBeNull();
  });
});

describe("namedPaceSpeedRange (cible « zone d'allure »)", () => {
  it("fourchette de la zone pour l'athlète, seuil 1 glissé dans les références", async () => {
    const { namedPaceSpeedRange, S1_REF_KEY } = await import("../namedPaces");
    const sv2 = namedPaceSpeedRange("sv2", { VMA: 17, VC: 15 });
    expect(sv2?.minKmh).toBeCloseTo(14.7);
    expect(sv2?.maxKmh).toBeCloseTo(15.3);
    const z2 = namedPaceSpeedRange("z2", { VC: 15, [S1_REF_KEY]: 13 });
    expect(z2?.maxKmh).toBeCloseTo(13);
  });

  it("null pour une clé inconnue ou sans donnée", async () => {
    const { namedPaceSpeedRange, isNamedPaceKey } = await import("../namedPaces");
    expect(namedPaceSpeedRange("sv2", {})).toBeNull();
    expect(namedPaceSpeedRange("z9", { VMA: 17 })).toBeNull();
    expect(isNamedPaceKey("tempo")).toBe(true);
    expect(isNamedPaceKey("Tempo")).toBe(false);
  });
});
