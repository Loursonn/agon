import { describe, it, expect } from "vitest";
import {
  activeChainsForDay, chainItemKey, countDoneWithChains, chainSlotsByKey, chainTotalMinutes, countWithChains,
  orderWithChains, parseChainItems, watchName, type SessionChain,
} from "../sessionChains";

const D = "2026-12-18";
const chain = (items: SessionChain["items"], id = "c1", day = D): SessionChain => ({ id, athleteId: "a", day, items });
const plio = { kind: "workout" as const, sessionId: "plio", warmup: true };
const run = { kind: "energy" as const, assignmentId: "e1", restBeforeMin: 5 };
const core = { kind: "workout" as const, sessionId: "core" };

describe("parseChainItems", () => {
  it("garde les éléments lisibles", () => {
    expect(parseChainItems([
      { kind: "workout", sessionId: "plio", warmup: true },
      { kind: "energy", assignmentId: "e1", restBeforeMin: 5 },
      { kind: "energy" }, "x", null,
    ])).toEqual([
      { kind: "workout", sessionId: "plio", warmup: true, restBeforeMin: null },
      { kind: "energy", assignmentId: "e1", warmup: false, restBeforeMin: 5 },
    ]);
    expect(parseChainItems(null)).toEqual([]);
  });
});

describe("activeChainsForDay", () => {
  it("garde un enchaînement dont les séances sont là", () => {
    const a = activeChainsForDay([chain([plio, run])], D, new Set(["workout:plio", "energy:e1"]));
    expect(a).toHaveLength(1);
    expect(a[0].keys).toEqual(["workout:plio", "energy:e1"]);
  });
  it("ignore une séance partie ailleurs ; moins de 2 → rien", () => {
    expect(activeChainsForDay([chain([plio, run])], D, new Set(["energy:e1"]))).toEqual([]);
    const a = activeChainsForDay([chain([plio, run, core])], D, new Set(["workout:plio", "workout:core"]));
    expect(a[0].keys).toEqual(["workout:plio", "workout:core"]);
  });
  it("autre jour : ignoré ; une séance dans deux liens : le premier gagne", () => {
    expect(activeChainsForDay([chain([plio, run], "c1", "2026-12-19")], D, new Set(["workout:plio", "energy:e1"]))).toEqual([]);
    const both = activeChainsForDay([chain([plio, run]), chain([run, core], "c2")], D, new Set(["workout:plio", "energy:e1", "workout:core"]));
    expect(both.map((c) => c.id)).toEqual(["c1"]);
  });
});

describe("compteur et ordre", () => {
  const active = activeChainsForDay([chain([plio, run])], D, new Set(["workout:plio", "energy:e1", "workout:core"]));
  it("un enchaînement compte pour une séance", () => {
    expect(countWithChains(["workout:plio", "energy:e1", "workout:core"], active)).toBe(2);
    expect(countWithChains(["workout:plio"], active)).toBe(1);
    expect(countWithChains([], active)).toBe(0);
  });
  it("faite seulement quand toutes ses séances le sont", () => {
    expect(countDoneWithChains(["workout:plio"], active)).toBe(0);
    expect(countDoneWithChains(["workout:plio", "energy:e1", "workout:core"], active)).toBe(2);
  });
  it("les séances liées se suivent dans l'ordre du lien", () => {
    const items = ["energy:e1", "workout:core", "workout:plio"];
    expect(orderWithChains(items, (k) => k, active)).toEqual(["workout:plio", "energy:e1", "workout:core"]);
  });
});

describe("montre et durée", () => {
  const active = activeChainsForDay([chain([plio, run, core])], D, new Set(["workout:plio", "energy:e1", "workout:core"]));
  const slots = chainSlotsByKey(active);
  it("préfixe 1/3, 2/3", () => {
    expect(watchName("Pliométrie basse", slots.get("workout:plio"))).toBe("1/3 Pliométrie basse");
    expect(watchName("10 × 400 m", slots.get(chainItemKey(run)))).toBe("2/3 10 × 400 m");
    expect(watchName("Footing", undefined)).toBe("Footing");
  });
  it("durée totale avec récup, « — » si une durée manque", () => {
    expect(chainTotalMinutes([15, 55, 10], [plio, run, core])).toBe(85);
    expect(chainTotalMinutes([15, null], [plio, run])).toBeNull();
  });
});
