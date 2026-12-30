import { describe, expect, it } from "vitest";
import {
  dossierView, legacyAthleteTabTarget, oldProfilDossierTarget, profilView, suiviView, visibleAthleteTabs, visibleSuiviViews,
} from "../coachAthleteTabs";

describe("visibleAthleteTabs", () => {
  it("affiche cinq onglets (Dossier à droite), HYROX étant une sous-vue de Suivi", () => {
    expect(visibleAthleteTabs(true).map((t) => t.key)).toEqual(["planning", "programmation", "suivi", "profil", "dossier"]);
    expect(visibleAthleteTabs(undefined)).toHaveLength(5);
    expect(visibleSuiviViews(true).map((v) => v.key)).toEqual(["performance", "sante", "hyrox", "bilan", "periode"]);
    expect(visibleSuiviViews(false).map((v) => v.key)).toEqual(["performance", "sante", "bilan", "periode"]);
  });
});

describe("sous-vues", () => {
  it("Suivi : Santé par défaut (Retours est dans Planning)", () => {
    expect(suiviView(null)).toBe("performance");
    expect(suiviView("n-importe")).toBe("performance");
    expect(suiviView("bilan")).toBe("bilan");
    expect(suiviView("wellness")).toBe("sante");
  });
  it("Profil : Athlète par défaut, anciennes sous-vues converties", () => {
    expect(profilView(null)).toBe("athlete");
    expect(profilView("strategie")).toBe("athlete");
    expect(profilView("general")).toBe("athlete");
    expect(profilView("sportif")).toBe("performance");
    expect(profilView("testing")).toBe("performance");
    expect(profilView("dossier")).toBe("athlete");
  });
  it("Dossier : Fiches par défaut ; anciennes adresses de Profil converties", () => {
    expect(dossierView(null)).toBe("fiches");
    expect(dossierView("wellness")).toBe("wellness");
    expect(dossierView("historique")).toBe("entrainements");
    expect(oldProfilDossierTarget("dossier", "historique")).toBe("entrainements");
    expect(oldProfilDossierTarget("dossier", null)).toBe("fiches");
    expect(oldProfilDossierTarget("staff", null)).toBe("staff");
    expect(oldProfilDossierTarget("performance", null)).toBeNull();
  });
});

describe("legacyAthleteTabTarget", () => {
  it.each([
    ["retours", "", "planning"],
    ["retours", "?vue=wellness", "suivi?view=sante"],
    ["retours", "?vue=sante", "suivi?view=sante"],
    ["retours", "?detail=wellness", "planning?detail=wellness"],
    ["wellness", "", "suivi?view=sante"],
    ["sante", "", "suivi?view=sante"],
    ["donnees", "", "dossier?view=entrainements"],
    ["review", "?week=2026-11-23", "suivi?view=bilan&week=2026-11-23"],
    ["tests", "", "profil?view=performance&s=tests"],
    ["profil-sportif", "", "profil?view=performance&s=cardio"],
    ["profil-sportif", "?view=testing", "profil?view=performance&s=tests"],
    ["profil-sportif", "?view=strategie", "profil"],
    ["profil-sportif", "?view=fiches", "dossier"],
    ["fiches", "", "dossier"],
    ["staff", "", "dossier?view=staff"],
  ] as const)("%s%s → %s", (seg, search, expected) => {
    expect(legacyAthleteTabTarget(seg, search)).toBe(expected);
  });
});
