import { describe, expect, it } from "vitest";
import {
  legacyAthleteTabTarget, profilView, suiviView, visibleAthleteTabs,
} from "../coachAthleteTabs";

describe("visibleAthleteTabs", () => {
  it("affiche cinq onglets avec HYROX, quatre sans", () => {
    expect(visibleAthleteTabs(true).map((t) => t.key)).toEqual(["planning", "programmation", "suivi", "profil", "hyrox"]);
    expect(visibleAthleteTabs(false).map((t) => t.key)).toEqual(["planning", "programmation", "suivi", "profil"]);
    expect(visibleAthleteTabs(undefined)).toHaveLength(4);
  });
});

describe("sous-vues", () => {
  it("Suivi : Retours par défaut", () => {
    expect(suiviView(null)).toBe("retours");
    expect(suiviView("n-importe")).toBe("retours");
    expect(suiviView("bilan")).toBe("bilan");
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
    ["retours", "?vue=wellness", "suivi?view=wellness"],
    ["retours", "?vue=sante", "suivi?view=sante"],
    ["retours", "?detail=wellness", "suivi?detail=wellness"],
    ["wellness", "", "suivi?view=wellness"],
    ["sante", "", "suivi?view=sante"],
    ["donnees", "", "suivi?view=historique"],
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
