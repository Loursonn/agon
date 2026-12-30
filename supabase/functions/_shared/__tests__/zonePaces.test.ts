import { describe, expect, it } from "vitest";
import {
  fmtZonePace, hrZonesOfTarget, paceIsEstimated, sixZoneBounds, vo2maxSpeed, withZoneRefs, zonePaces, zoneTag, zoneTargetHint,
} from "../domain/zonePaces";
import { zoneNames } from "../domain/hrZones";
import { yoxxZoneOf } from "../domain/trainingLoad";
import { zoneBpmRange } from "../garminTraining/targets";

// FC max 200 : 65 / 72 / 80 / 87 / 95 % (bornes validées par Hugo le 29/12/2026).
const B6 = [130, 144, 160, 174, 190];

describe("modèle 6 zones", () => {
  it("bornes FC, étiquettes et noms", () => {
    expect(sixZoneBounds(200)).toEqual(B6);
    expect(sixZoneBounds(null)).toBeNull();
    expect([1, 2, 3, 4, 5, 6].map((z) => zoneTag(z, 6))).toEqual(["Z1", "Z2", "Z3", "Z4a", "Z4b", "Z5"]);
    expect(zoneTag(4, 5)).toBe("Z4");
    expect(zoneTag(7, 7)).toBe("Z7");
    expect(zoneNames(6)).toHaveLength(6);
  });

  it("allures depuis la VC, sprint au-dessus de la VMA", () => {
    const rows = zonePaces(6, { VC: 15, VMA: 18 })!;
    expect(rows.map((r) => r.tag)).toEqual(["Z1", "Z2", "Z3", "Z4a", "Z4b", "Z5", "Z6"]);
    expect(rows[1].loKmh).toBeCloseTo(11.25);
    expect(rows[1].hiKmh).toBeCloseTo(12.6);
    expect(rows[5].hiKmh).toBe(18);
    expect(rows[6]).toMatchObject({ hrZone: null, loKmh: 18, hiKmh: null });
    expect(fmtZonePace(rows[1])).toBe("4:46–5:20");
    expect(fmtZonePace(rows[6])).toBe("3:20 et plus vite");
  });

  it("5 zones : seuil coupé en allure seulement, VO₂max sans plafond", () => {
    const rows = zonePaces(5, { VC: 15, VMA: 18 })!;
    expect(rows.map((r) => r.hrZone)).toEqual([1, 2, 3, 4, 4, 5]);
    expect(rows[5].hiKmh).toBeNull();
  });

  it("jamais d'allure inventée : sans VC, en 3 ou 7 zones, ou VMA incohérente", () => {
    expect(zonePaces(6, { VMA: 18 })).toBeNull();
    expect(zonePaces(3, { VC: 15 })).toBeNull();
    expect(zonePaces(7, { VC: 15 })).toBeNull();
    expect(vo2maxSpeed({ VC: 15, VMA: 15 })).toBeNull();
    expect(fmtZonePace(zonePaces(6, { VC: 15, VMA: 15 })![6])).toBe("—");
  });

  it("sans VMA : plafond de Z5 estimé, et marqué comme tel", () => {
    const refs = { VC: 17 };
    const rows = zonePaces(6, refs)!;
    expect(rows[6].loKmh).toBeCloseTo(20);
    expect(paceIsEstimated(rows[6], refs)).toBe(true);
    expect(paceIsEstimated(rows[1], refs)).toBe(false);
  });

  it("charge : Z1-Z2 → 1, Z3 à Z4b → 2, Z5 → 3", () => {
    expect([1, 2, 3, 4, 5, 6].map((z) => yoxxZoneOf(z, 6))).toEqual([1, 1, 2, 2, 2, 3]);
  });
});

describe("cible « Zone n » d'une séance", () => {
  it("Zone 4 couvre Z4a et Z4b, Zone 5 est Z5", () => {
    expect(hrZonesOfTarget(4, 6)).toEqual({ first: 4, last: 5 });
    expect(hrZonesOfTarget(5, 6)).toEqual({ first: 6, last: 6 });
    expect(hrZonesOfTarget(4, 5)).toEqual({ first: 4, last: 4 });
    expect(hrZonesOfTarget(4, 3)).toBeNull();
  });

  it("montre : la Zone 5 part au-dessus de 95 %, pas à 87-95 %", () => {
    expect(zoneBpmRange(5, B6, 50, 200)).toEqual({ low: 190, high: 200 });
    expect(zoneBpmRange(4, B6, 50, 200)).toEqual({ low: 160, high: 189 });
    expect(zoneBpmRange(4, [130, 145, 160, 172], 50, 200)).toEqual({ low: 160, high: 171 });
  });

  it("FC d'abord en basse intensité, allure d'abord en haute", () => {
    const refs = withZoneRefs({ VC: 15, VMA: 18 }, B6, true);
    expect(zoneTargetHint(2, refs)).toBe("130–143 bpm · 4:46–5:20 /km");
    expect(zoneTargetHint(4, refs)).toBe("3:53–4:27 /km · 160–189 bpm");
    expect(zoneTargetHint(1, refs)).toBe("jusqu'à 129 bpm · 5:20–6:40 /km");
  });

  it("hors course : la FC seule ; sans bornes ou en 3 zones : rien", () => {
    expect(zoneTargetHint(5, withZoneRefs({ VC: 15 }, B6, false))).toBe("dès 190 bpm");
    expect(zoneTargetHint(2, { VC: 15 })).toBeNull();
    expect(zoneTargetHint(2, withZoneRefs({ VC: 15 }, [150, 170], true))).toBeNull();
  });
});
