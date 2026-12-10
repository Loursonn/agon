import { describe, expect, it } from "vitest";
import { formatSet } from "../usePrevWorkoutSets";

describe("formatSet (« Préc. » de la muscu)", () => {
  it("montre une série faite", () => {
    expect(formatSet({ done: true, kg: 82.5, reps: 8 })).toBe("82,5×8");
  });
  it("ne montre pas la prescription d'une série non cochée ou passée", () => {
    expect(formatSet({ done: false, kg: 80, reps: 8 })).toBe("—");
    expect(formatSet({ done: true, skipped: true, kg: 80, reps: 8 })).toBe("—");
    expect(formatSet(undefined)).toBe("—");
  });
});
