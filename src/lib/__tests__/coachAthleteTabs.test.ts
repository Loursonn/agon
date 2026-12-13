import { describe, expect, it } from "vitest";
import {
  legacyAthleteTabTarget, profilView, suiviView, visibleAthleteTabs, visibleSuiviViews,
} from "../coachAthleteTabs";

describe("visibleAthleteTabs", () => {
  it("affiche quatre onglets, HYROX étant une sous-vue de Suivi", () => {
    expect(visibleAthleteTabs(true).map((t) => t.key)).toEqual(["planning", "programmation", "suivi", "profil"]);
    expect(visibleAthleteTabs(undefined)).toHaveLength(4);
    expect(visibleSuiviViews(true).map((v) => v.key)).toEqual(["retours", "sante", "hyrox", "bilan"]);
    expect(visibleSuiviViews(false).map((v) => v.key)).toEqual(["retours", "sante", "bilan"]);
  });
});

describe("sous-vues", () => {
  it("Suivi : Retours par défaut", () => {
    expect(suiviView(null)).toBe("retours");
    expect(suiviView("n-importe")).toBe("retours");
    expect(suiviView("bilan")).toBe("bilan");
    expect(suiviView("wellness")).toBe("sante");
  });
  it("Profil : Profil sportif par défaut, strategie → général", () => {
    expect(profilView(null)).toBe("sportif");
    expect(profilView("strategie")).toBe("general");
    expect(profilView("fiches")).toBe("fiches");
  });
});

describe("legacyAthleteTabTarget", () => {
  it.each([
    ["retours", "", "suivi"],
    ["retours", "?vue=wellness", "suivi?view=sante"],
    ["retours", "?vue=sante", "suivi?view=sante"],
    ["retours", "?detail=wellness", "suivi?detail=wellness"],
    ["wellness", "", "suivi?view=sante"],
    ["sante", "", "suivi?view=sante"],
    ["donnees", "", "profil?view=historique"],
    ["review", "?week=2026-11-23", "suivi?view=bilan&week=2026-11-23"],
    ["tests", "", "profil?view=testing"],
    ["profil-sportif", "", "profil"],
    ["profil-sportif", "?view=testing", "profil?view=testing"],
    ["profil-sportif", "?view=strategie", "profil?view=general"],
    ["fiches", "", "profil?view=fiches"],
    ["staff", "", "profil?view=staff"],
  ] as const)("%s%s → %s", (seg, search, expected) => {
    expect(legacyAthleteTabTarget(seg, search)).toBe(expected);
  });
});
