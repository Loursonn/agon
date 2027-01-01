import { describe, expect, it } from "vitest";
import { composeNotification } from "../notificationText.ts";

const ID = "11111111-2222-3333-4444-555555555555";
const ATH = "66666666-2222-3333-4444-555555555555";
const parts = (p: Record<string, unknown>) => ({
  for: "athlete", what: "propose", appointment: ID, athlete: ATH, name: "Hugo", starts_at: "2027-01-09T09:00:00+00:00",
  timezone: "Europe/Paris", minutes: 45, day: "2027-01-09", phone: false, ...p,
});

describe("notifications de rendez-vous", () => {
  it("proposition : qui, quand, combien de temps, et le bon rendez-vous au clic", () => {
    expect(composeNotification("rdv", parts({}))).toEqual({
      title: "Hugo te propose un appel", body: "Samedi 9 janvier à 10\u00a0h, 45 min. Tu seras là ?",
      url: `/athlete?rdv=${ID}`, tag: "agon-rdv-11111111",
    });
  });
  it("coach : ouvre la fiche du bon athlète", () => {
    const m = composeNotification("rdv", parts({ for: "coach", what: "choisit", name: "Léa" }));
    expect(m?.title).toBe("Léa a choisi un autre créneau");
    expect(m?.url).toBe(`/coach/athletes/${ATH}/planning?rdv=${ID}`);
  });
  it.each(["propose", "deplace", "relance", "annule", "rappel"])("athlète, %s : un texte", (what) => {
    expect(composeNotification("rdv", parts({ what }))?.body).toBeTruthy();
  });
  it.each(["accepte", "choisit", "reserve", "deplace", "refuse", "annule", "sans_reponse"])("coach, %s : un texte", (what) => {
    expect(composeNotification("rdv", parts({ for: "coach", what }))?.body).toBeTruthy();
  });
  it("rien d'inconnu ni d'incomplet ne part", () => {
    expect(composeNotification("rdv", parts({ what: "autre" }))).toBeNull();
    expect(composeNotification("rdv", parts({ appointment: "x" }))).toBeNull();
    expect(composeNotification("rdv", {})).toBeNull();
  });
});
