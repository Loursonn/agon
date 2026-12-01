import { describe, expect, it } from "vitest";
import { activeAthleteTab, progresRedirect, progresView, showNutritionTab } from "../athleteTabs";
import { listWeighIns } from "../weighIns";

describe("showNutritionTab", () => {
  it("stratégie ou repas saisis, sinon masqué", () => {
    expect(showNutritionTab(null, {})).toBe(false);
    expect(showNutritionTab(undefined, undefined)).toBe(false);
    expect(showNutritionTab({ strategy: "seche" }, {})).toBe(true);
    expect(showNutritionTab(null, { "2026-11-30": {} })).toBe(true);
  });
});

describe("activeAthleteTab", () => {
  it.each([
    ["/athlete", ""],
    ["/athlete/program/activity/x", "program"],
    ["/athlete/program/workout/1", "program"],
    ["/athlete/progres", "progres"],
    ["/athlete/zones", "progres"],
    ["/athlete/montres", "profil"],
    ["/athlete/alim/", "alim"],
    ["/athlete/review", ""],
  ])("%s → %s", (path, tab) => expect(activeAthleteTab(path)).toBe(tab));
});

describe("Progrès", () => {
  it("vue HYROX seulement si le suivi est activé", () => {
    expect(progresView("hyrox", false)).toBe("tendances");
    expect(progresView("hyrox", true)).toBe("hyrox");
    expect(progresView("tests", false)).toBe("tests");
    expect(progresView(null, true)).toBe("tendances");
  });
  it("les anciennes adresses gardent leurs paramètres", () => {
    expect(progresRedirect("tests", "?valeur=abc")).toBe("/athlete/progres?valeur=abc&onglet=tests");
    expect(progresRedirect("hyrox", "?race=r1")).toBe("/athlete/progres?race=r1&onglet=hyrox");
  });
});

describe("listWeighIns", () => {
  it("mélange les deux formats de clé, plus récente d'abord, sans valeur vide", () => {
    expect(listWeighIns({ "20261018": 70, "2026-11-02": 71, "20261101": 0, "20261103": null })).toEqual([
      { date: "2026-11-02", kg: 71 }, { date: "2026-10-18", kg: 70 },
    ]);
    expect(listWeighIns(null)).toEqual([]);
  });
});
