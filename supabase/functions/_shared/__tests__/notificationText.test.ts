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
});
