import { describe, expect, it } from "vitest";
import { formeLevel, rpeLevel, RPE_LABELS } from "@/lib/rpeScale";

describe("rpeScale", () => {
  it("RPE : 1-4 vert, 5-7 orange, 8-10 rouge", () => {
    expect([1, 4, 5, 7, 8, 10].map(rpeLevel)).toEqual(["vert", "vert", "orange", "orange", "rouge", "rouge"]);
  });
  it("Forme : sens inverse, 1-2 rouge, 3 orange, 4-5 vert", () => {
    expect([1, 2, 3, 4, 5].map(formeLevel)).toEqual(["rouge", "rouge", "orange", "vert", "vert"]);
  });
  it("un mot par note de 1 à 10", () => {
    expect(Object.keys(RPE_LABELS)).toHaveLength(10);
  });
});
