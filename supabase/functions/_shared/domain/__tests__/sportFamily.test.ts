import { describe, expect, it } from "vitest";
import { familyLabel, groupCarried, isCarriedFamily, isRunningSport, sportFamilyOf, volumeByFamily } from "../sportFamily";

describe("familles de sport", () => {
  it("course : montre, fichier, saisie Agon ; marche et rando exclues", () => {
    expect(isRunningSport("TRAIL_RUNNING")).toBe(true);
    expect(isRunningSport("walking")).toBe(false);
    expect(sportFamilyOf("course")).toBe("course");
    expect(sportFamilyOf("treadmill_running")).toBe("course");
  });

  it("sports portés", () => {
    for (const [raw, fam] of [
      ["road_biking", "velo"], ["INDOOR_CYCLING", "velo"], ["velo", "velo"], ["lap_swimming", "natation"],
      ["indoor_rowing", "rameur"], ["skierg", "skierg"], ["backcountry_skiing", "ski"], ["elliptical", "elliptique"],
    ] as const) {
      expect(sportFamilyOf(raw)).toBe(fam);
      expect(isCarriedFamily(fam)).toBe(true);
    }
    expect(sportFamilyOf("hiking")).toBe("rando");
    expect(isCarriedFamily("rando")).toBe(false); // impact au sol : à part (Hugo, 13/12)
    expect(isCarriedFamily("course")).toBe(false);
    expect(isCarriedFamily("muscu")).toBe(false);
  });

  it("volume : durée + distance utile, tri décroissant", () => {
    const v = volumeByFamily([
      { family: "velo", seconds: 3600, meters: 30_000 },
      { family: "velo", seconds: 1800, meters: null },
      { family: "course", seconds: 7200, meters: 20_000 },
      { family: "muscu", seconds: 3000, meters: 1200 }, // distance de montre ignorée en muscu
      { family: "rameur", seconds: null, meters: null }, // rien de réalisé
    ]);
    expect(v).toEqual([
      { family: "course", minutes: 120, km: 20 },
      { family: "velo", minutes: 90, km: 30 },
      { family: "muscu", minutes: 50, km: null },
    ]);
  });

  it("regroupement des sports portés : un total en durée, sans km", () => {
    const g = groupCarried([
      { family: "course", minutes: 120, km: 20 },
      { family: "velo", minutes: 90, km: 30 },
      { family: "rameur", minutes: 40, km: 8 },
      { family: "muscu", minutes: 50, km: null },
    ]);
    expect(g).toEqual([
      { family: "porte", minutes: 130, km: null },
      { family: "course", minutes: 120, km: 20 },
      { family: "muscu", minutes: 50, km: null },
    ]);
    expect(familyLabel("porte")).toBe("Sports portés");
    expect(groupCarried([{ family: "course", minutes: 10, km: 2 }])).toEqual([{ family: "course", minutes: 10, km: 2 }]);
  });
});
