import { describe, expect, it } from "vitest";
import { targetSpeedKmh } from "@shared/domain/trainingLoad";

// L'éditeur stocke une borne vide à 0 : elle ne doit ni doubler la vitesse ni s'afficher.
describe("allure avec une seule borne", () => {
  const ctx = { speedRefs: {}, csKmh: null } as never;
  it("5:00/km seul → 12 km/h (pas 24)", () => {
    expect(targetSpeedKmh({ kind: "pace", min_s_per_unit: 300, max_s_per_unit: 0 } as never, ctx)).toBeCloseTo(12);
    expect(targetSpeedKmh({ kind: "pace", min_s_per_unit: 0, max_s_per_unit: 300 } as never, ctx)).toBeCloseTo(12);
  });
  it("deux bornes → milieu", () => {
    expect(targetSpeedKmh({ kind: "pace", min_s_per_unit: 240, max_s_per_unit: 360 } as never, ctx)).toBeCloseTo(12);
  });
});

import { mainTarget } from "@/lib/energy/energyRun";
describe("affichage d'une allure à une borne", () => {
  it("4:00/km seul → « 4:00 », pas « —–4:00 »", () => {
    const r = mainTarget({ type: "work", duration: { kind: "time", value: 60 }, target: { kind: "pace", min_s_per_unit: 240, max_s_per_unit: 0 } } as never);
    expect(r?.value).not.toContain("—");
  });
});
