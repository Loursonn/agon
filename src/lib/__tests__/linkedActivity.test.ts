import { describe, expect, it } from "vitest";
import { coachSeancePath, linkedActivityId, plannedEnergyFromState, plannedEnergyOf, seanceNavState, type LinkCard } from "@/lib/linkedActivity";

const card = (over: Partial<LinkCard> = {}): LinkCard => ({
  planned: { kind: "energy", id: "as-1" },
  activityId: "act-1",
  state: "done",
  ...over,
});

describe("linkedActivityId — clic sur une séance prévue", () => {
  it("séance énergie liée (confirmée) : ouvre l'activité", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card()] })).toBe("act-1");
  });

  it("lien « à confirmer » : ouvre l'activité aussi", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card({ state: "toConfirm" })] })).toBe("act-1");
  });

  it("synchro en cours (pas encore de courbes) : comportement habituel", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card({ state: "syncing" })], watchRun: { activityId: "act-9" } })).toBeNull();
  });

  it("séance non liée : comportement habituel", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card({ planned: { kind: "energy", id: "as-2" } })] })).toBeNull();
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card({ state: "planned", activityId: null })] })).toBeNull();
    expect(linkedActivityId({ type: "energy", id: "as-1" }, {})).toBeNull();
  });

  it("muscu liée : garde son récapitulatif (séries, charges)", () => {
    expect(linkedActivityId({ type: "workout", id: "as-1" }, { cards: [card({ planned: { kind: "workout", id: "as-1" } })] })).toBeNull();
  });

  it("ne confond pas une muscu et une séance énergie de même id", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card({ planned: { kind: "workout", id: "as-1" } })] })).toBeNull();
  });

  it("Retours : la sortie de course rapprochée suffit", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { watchRun: { activityId: "act-7" } })).toBe("act-7");
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { watchRun: null })).toBeNull();
  });

  it("le lien du planning passe avant la sortie rapprochée", () => {
    expect(linkedActivityId({ type: "energy", id: "as-1" }, { cards: [card()], watchRun: { activityId: "act-7" } })).toBe("act-1");
  });
});

describe("séance prévue dans l'écran de l'activité", () => {
  it("chemin de l'onglet Séance", () => {
    expect(coachSeancePath("ath", "act")).toBe("/coach/athletes/ath/seance/act");
  });

  it("le lien du planning donne la séance énergie prévue", () => {
    expect(plannedEnergyOf({ plannedKind: "energy", plannedId: "as-1" }, null)).toBe("as-1");
  });

  it("un lien vers une muscu ou une compétition : pas de boutons énergie", () => {
    expect(plannedEnergyOf({ plannedKind: "workout", plannedId: "w-1" }, seanceNavState({ to: "/x", label: "X" }, "as-1"))).toBeNull();
  });

  it("sans lien en base : la séance passée par la vue d'origine (Retours)", () => {
    const state = seanceNavState({ to: "/coach/athletes/a/retours", label: "Retours" }, "as-3");
    expect(plannedEnergyOf(null, state)).toBe("as-3");
    expect(plannedEnergyFromState(state)).toBe("as-3");
  });

  it("état absent ou invalide : rien", () => {
    expect(plannedEnergyFromState(null)).toBeNull();
    expect(plannedEnergyFromState({ plannedEnergyId: 3 })).toBeNull();
    expect(plannedEnergyFromState({ plannedEnergyId: "" })).toBeNull();
    expect(plannedEnergyOf(undefined, undefined)).toBeNull();
  });
});
