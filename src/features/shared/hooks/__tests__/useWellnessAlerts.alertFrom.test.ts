import { describe, expect, it } from "vitest";
import { alertFrom } from "../useWellnessAlerts";
import type { WellnessAssessment } from "@/lib/wellnessBaseline";

const alerte: WellnessAssessment = {
  level: "alerte", date: "2026-11-29", baselineBuilding: false, baselineCount: 20, twoConsecutive: false,
  deviations: [{ item: "score", label: "Score global", value: 60, mean: 69.5, sd: 3, z: -3, level: "alerte" }],
};
const none: WellnessAssessment = { ...alerte, level: "none", deviations: [] };

describe("alertFrom : le feu enregistré est le verdict unique", () => {
  it("feu vert : aucune alerte, même avec un écart à l'habitude", () => {
    expect(alertFrom(alerte, { light: "green", sentence: "Aucun signal." })).toBeNull();
  });

  it("feu orange / rouge : niveau et phrase du feu", () => {
    expect(alertFrom(none, { light: "orange", sentence: "Douleur 4/10." })).toEqual({ level: "vigilance", light: "orange", text: "Douleur 4/10." });
    expect(alertFrom(none, { light: "red", sentence: "Charge en hausse." })).toEqual({ level: "alerte", light: "red", text: "Charge en hausse." });
  });

  it("sans feu enregistré : l'alerte d'écart à l'habitude reste", () => {
    const a = alertFrom(alerte, undefined);
    expect(a?.level).toBe("alerte");
    expect(a?.light).toBeNull();
    expect(a?.text).toMatch(/habitude/);
    expect(alertFrom(none, undefined)).toBeNull();
  });
});
