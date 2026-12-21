import { describe, expect, it } from "vitest";
import { estimateVcFromVma, isVcEstimated, usesEstimatedVc, VC_ESTIMATED_KEY, VC_FROM_VMA_FACTOR, withEstimatedVc } from "../vcEstimate";
import { namedPaceInputsFromRefs } from "../namedPaces";

describe("vcEstimate", () => {
  it("VC ≈ 0,85 × VMA", () => {
    expect(VC_FROM_VMA_FACTOR).toBe(0.85);
    expect(estimateVcFromVma(20)).toBeCloseTo(17);
    expect(estimateVcFromVma(null)).toBeNull();
    expect(estimateVcFromVma(0)).toBeNull();
  });
  it("garde la VC de l'athlète quand elle existe", () => {
    const refs = { VMA: 20, VC: 16 };
    expect(withEstimatedVc(refs)).toBe(refs);
    expect(isVcEstimated(refs)).toBe(false);
  });
  it("estime la VC depuis la VMA et le signale", () => {
    const r = withEstimatedVc({ VMA: 20 });
    expect(r.VC).toBeCloseTo(17);
    expect(r[VC_ESTIMATED_KEY]).toBe(1);
    expect(isVcEstimated(r)).toBe(true);
    expect(usesEstimatedVc("VC", r)).toBe(true);
    expect(usesEstimatedVc("VMA", r)).toBe(false);
  });
  it("sans VC ni VMA : rien d'inventé", () => {
    const refs = { FCmax: 190 };
    expect(withEstimatedVc(refs)).toBe(refs);
    expect(isVcEstimated(refs)).toBe(false);
  });
  it("les allures nommées ignorent la VC estimée (repli % VMA)", () => {
    expect(namedPaceInputsFromRefs(withEstimatedVc({ VMA: 20 })).csKmh).toBeNull();
    expect(namedPaceInputsFromRefs({ VMA: 20, VC: 16 }).csKmh).toBe(16);
  });
});

import { targetSpeedKmh } from "../trainingLoad";
describe("targetSpeedKmh — % VC sans VC", () => {
  const ctx = (speedRefs: Record<string, number>, csKmh: number | null = null) =>
    ({ bounds: null, fcmax: null, speedRefs, s1Kmh: null, csKmh }) as never;
  const t = { kind: "pace_test_pct", test_metric: "VC", min: 90, max: 90 } as never;
  it("estime depuis la VMA, garde la VC réelle, rien sans VMA", () => {
    expect(targetSpeedKmh(t, ctx({ VMA: 20 }))).toBeCloseTo(15.3);
    expect(targetSpeedKmh(t, ctx({ VMA: 20 }, 16))).toBeCloseTo(14.4);
    expect(targetSpeedKmh(t, ctx({}))).toBeNull();
  });
});
