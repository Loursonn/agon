import { describe, expect, it } from "vitest";
import { targetSpeedKmh, targetZone, type PlanContext } from "../trainingLoad";

const ctx: PlanContext = { mixed: false, bounds: null, fcmax: null, speedRefs: { VMA: 18 }, s1Kmh: 12.6, csKmh: 15 };
const none: PlanContext = { mixed: false, bounds: null, fcmax: null, speedRefs: {}, s1Kmh: null, csKmh: null };

describe("charge YOXX · cible « zone d'allure »", () => {
  it("vitesse de l'athlète : SV2 = VC, VO2max = 95–100 % VMA", () => {
    expect(targetSpeedKmh({ kind: "pace_zone", zone: "sv2" }, ctx)).toBeCloseTo(15);
    expect(targetSpeedKmh({ kind: "pace_zone", zone: "vo2max" }, ctx)).toBeCloseTo(17.55);
    expect(targetSpeedKmh({ kind: "pace_zone", zone: "nope" }, ctx)).toBeNull();
  });

  it("zone par la vitesse, sinon zone usuelle de l'allure", () => {
    expect(targetZone({ kind: "pace_zone", zone: "ef" }, ctx)).toBe(1);
    expect(targetZone({ kind: "pace_zone", zone: "vo2max" }, ctx)).toBe(3);
    expect(targetZone({ kind: "pace_zone", zone: "tempo" }, none)).toBe(2);
    expect(targetZone({ kind: "pace_zone", zone: "vma" }, none)).toBe(3);
  });
});
