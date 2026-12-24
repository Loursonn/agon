import { describe, expect, it } from "vitest";
import { composeNotification, listNames } from "../notificationText";

describe("composeNotification", () => {
  it("liste de noms", () => {
    expect(listNames([])).toBe("");
    expect(listNames(["A"])).toBe("A");
    expect(listNames(["A", "B"])).toBe("A et B");
    expect(listNames(["A", "B", "C"])).toBe("A, B et 1 autre");
    expect(listNames(["A", "B", "C", "D"])).toBe("A, B et 2 autres");
  });

  it("matin : wellness et séance d'hier dans un seul message", () => {
    const m = composeNotification("morning", { wellness: true, missed: ["Force haut"] })!;
    expect(m.title).toBe("Comment tu te sens ce matin ?");
    expect(m.body).toContain("wellness");
    expect(m.body).toContain("Force haut");
    expect(m.url).toBe("/athlete");
  });

  it("matin : seulement la séance d'hier → page programme", () => {
    const m = composeNotification("morning", { wellness: false, missed: ["A", "B"] })!;
    expect(m.body).toBe("2 séances d'hier pas encore saisies : A et B.");
    expect(m.url).toBe("/athlete/program");
  });

  it("rien à dire → pas de message", () => {
    expect(composeNotification("morning", { wellness: false, missed: [] })).toBeNull();
    expect(composeNotification("evening", { program: false, tomorrow: [] })).toBeNull();
  });

  it("soir : compétition et programme", () => {
    const m = composeNotification("evening", {
      program: true,
      tomorrow: [{ kind: "competition", name: "Hyrox Paris" }, { kind: "test", name: "VMA" }],
    })!;
    expect(m.title).toBe("C'est demain");
    expect(m.body.split("\n")).toEqual([
      "Demain : Hyrox Paris. Bonne compét' !",
      "Test demain : VMA.",
      "Ton coach a modifié ton programme.",
    ]);
  });

  it("retour du coach : prénom et pluriel", () => {
    expect(composeNotification("coach", { count: 1, authors: ["Agon"] })!.body).toBe("Agon t'a laissé un message.");
    const m = composeNotification("coach", { count: 3, authors: ["Agon", "Tito"] })!;
    expect(m.title).toBe("3 nouveaux retours");
    expect(m.body).toBe("Agon et Tito t'ont laissé un message.");
    expect(composeNotification("coach", {})!.body).toBe("Ton coach t'a laissé un message.");
  });

  it("montre : nom de la marque", () => {
    expect(composeNotification("watch", { providers: ["coros"] })!.body).toMatch(/^COROS ne synchronise plus/);
    expect(composeNotification("watch", {})!.url).toBe("/athlete/montres");
  });

  it("relance du coach : texte fixe, ouvre l'accueil athlète", () => {
    const m = composeNotification("nudge")!;
    expect(m.title).toBe("Ton coach attend ton wellness");
    expect(m.url).toBe("/athlete");
  });

  it("aucune valeur de santé dans les textes", () => {
    const all = (["morning", "wellness2", "evening", "coach", "watch", "test", "nudge"] as const)
      .map((k) => composeNotification(k, { wellness: true, missed: ["x"], program: true, tomorrow: [{ kind: "test", name: "y" }] }))
      .filter(Boolean)
      .map((m) => `${m!.title} ${m!.body}`)
      .join(" ");
    expect(all).not.toMatch(/\d+\s*\/\s*10|sommeil|douleur|fatigue/i);
  });

  const ID = "00000000-0000-4000-a000-000000000a01";
  const ID2 = "00000000-0000-4000-a000-000000000a02";

  it("coach : douleur annoncée sans dire quoi, lien direct vers la santé", () => {
    const m = composeNotification("team", { at: "12241230", items: [{ kind: "athlete_alert", name: "Léa", athlete: ID }] })!;
    expect(m.body).toBe("Léa a signalé quelque chose d'important.");
    expect(`${m.title} ${m.body}`).not.toMatch(/douleur|bless|santé/i);
    expect(m.url).toBe(`/coach/athletes/${ID}/suivi?view=sante`);
    expect(m.tag).toBe("agon-team-12241230");
    expect(m.tag.length).toBeLessThanOrEqual(32);
  });

  it("coach : faits groupés, l'urgent d'abord, prénoms sans doublon", () => {
    const m = composeNotification("team", { items: [
      { kind: "athlete_comment", name: "Léa", athlete: ID },
      { kind: "athlete_comment", name: "Léa", athlete: ID },
      { kind: "athlete_comment", name: "Tom", athlete: ID2 },
      { kind: "athlete_activated", name: "Tom", athlete: ID2 },
      { kind: "athlete_alert", name: "Tom", athlete: ID2 },
    ] })!;
    expect(m.title).toBe("Du nouveau chez tes athlètes");
    expect(m.body.split("\n")).toEqual([
      "Tom a signalé quelque chose d'important.",
      "Léa et Tom ont commenté leur séance.",
      "Tom a activé ses notifications.",
    ]);
    expect(m.url).toBe("/coach");
    expect(composeNotification("team", { items: [] })).toBeNull();
  });

  it("coach : identifiant inattendu → accueil, jamais une adresse fabriquée", () => {
    const m = composeNotification("team", { items: [{ kind: "athlete_alert", name: "", athlete: "../x" }] })!;
    expect(m.url).toBe("/coach");
    expect(m.body).toBe("Un athlète a signalé quelque chose d'important.");
  });

  it("coach, matin : séances d'hier", () => {
    const one = composeNotification("team_morning", { items: [{ kind: "athlete_missed", name: "Léa", athlete: ID }] })!;
    expect(one.body).toBe("Léa n'a pas validé sa séance d'hier.");
    expect(one.url).toBe(`/coach/athletes/${ID}/planning`);
    const many = composeNotification("team_morning", { items: [
      { kind: "athlete_missed", name: "Léa", athlete: ID }, { kind: "athlete_missed", name: "Tom", athlete: ID2 },
    ] })!;
    expect(many.body).toBe("Léa et Tom n'ont pas validé leur séance d'hier.");
    expect(many.url).toBe("/coach");
  });

  it("essai : ouvre l'espace de celui qui l'a demandé", () => {
    expect(composeNotification("test", {})!.url).toBe("/athlete/profil");
    expect(composeNotification("test", { coach: true })!.url).toBe("/coach");
  });
});
