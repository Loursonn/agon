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

  // ── Clic précis : la cible vient de `_notification_target` ──
  const EL = "00000000-0000-4000-a000-0000000000e1";
  const team = (kind: string, target: unknown) =>
    composeNotification("team", { items: [{ kind, name: "Léa", athlete: ID, target }] })!.url;
  const coach = (target: unknown, count = 1) => composeNotification("coach", { count, authors: ["Hugo"], target })!.url;

  it("coach : le clic ouvre la blessure, la séance commentée, le bilan de la bonne semaine", () => {
    expect(team("athlete_alert", { type: "injury", id: EL })).toBe(`/coach/athletes/${ID}/suivi?view=sante&blessure=${EL}`);
    expect(team("athlete_comment", { type: "workout", id: EL, day: "2026-12-29" })).toBe(`/coach/athletes/${ID}/planning?week=2026-12-29&mot=workout:${EL}`);
    expect(team("athlete_comment", { type: "energy", id: EL, day: "2026-12-29" })).toBe(`/coach/athletes/${ID}/planning?week=2026-12-29&mot=energy:${EL}`);
    expect(team("athlete_review", { type: "review", id: EL, day: "2026-12-21" })).toBe(`/coach/athletes/${ID}/suivi?view=bilan&week=2026-12-21`);
  });

  it("coach : sans cible (ancienne base, élément supprimé) ou cible douteuse, la page générale", () => {
    expect(team("athlete_comment", null)).toBe(`/coach/athletes/${ID}/planning`);
    expect(team("athlete_review", null)).toBe("/coach/reviews");
    expect(team("athlete_alert", { type: "injury", id: "../x" })).toBe(`/coach/athletes/${ID}/suivi?view=sante`);
    expect(team("athlete_comment", { type: "workout", id: "x&y", day: "hier" })).toBe(`/coach/athletes/${ID}/planning`);
  });

  it("coach, matin : la semaine de la séance d'hier", () => {
    const m = composeNotification("team_morning", { items: [{ kind: "athlete_missed", name: "Léa", athlete: ID, target: { type: "day", day: "2026-12-27" } }] })!;
    expect(m.url).toBe(`/coach/athletes/${ID}/planning?week=2026-12-27`);
  });

  it("athlète : le clic ouvre la séance ou la fiche commentée, le mot de la semaine sur l'accueil", () => {
    expect(coach({ type: "workout", id: EL })).toBe(`/athlete/program/workout/${EL}`);
    expect(coach({ type: "doc", id: EL })).toBe(`/athlete/program?vue=fiches&fiche=${EL}`);
    expect(coach({ type: "retour", id: EL, day: "2026-12-21" })).toBe("/athlete");
    expect(coach(null, 3)).toBe("/athlete");
    expect(coach(undefined)).toBe("/athlete/review");
  });

  it("athlète, matin : la séance d'hier s'il n'y en a qu'une et rien d'autre à faire", () => {
    const url = (p: Record<string, unknown>) => composeNotification("morning", { target: { type: "workout", id: EL }, ...p })!.url;
    expect(url({ missed: ["Force"] })).toBe(`/athlete/program/workout/${EL}`);
    expect(url({ missed: ["Force"], wellness: true })).toBe("/athlete");
    expect(url({ missed: ["Force", "Seuil"], target: null })).toBe("/athlete/program");
  });

  it("essai : ouvre l'espace de celui qui l'a demandé", () => {
    expect(composeNotification("test", {})!.url).toBe("/athlete/profil");
    expect(composeNotification("test", { coach: true })!.url).toBe("/coach");
  });
});
