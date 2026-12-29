import { describe, expect, it } from "vitest";
import { glancePlan, glanceRange, glanceWeeks, planBlockShift, type GlanceTree } from "@/lib/cycleGlance";
import type { SessionLoad } from "@shared/domain/trainingLoad";

/** Préparation du 4 janvier au 28 février 2027 : A (3 sem.), B (3 sem., décharge en S3), C (2 sem., 2ᵉ méso). */
const tree: GlanceTree = {
  macrocycles: [{ id: "ma", name: "Prépa", start_date: "2027-01-04", end_date: "2027-02-28" }],
  mesocycles: [
    { id: "m1", macrocycle_id: "ma", name: "Méso 1", start_date: "2027-01-04", end_date: "2027-02-14" },
    { id: "m2", macrocycle_id: "ma", name: "Méso 2", start_date: "2027-02-15", end_date: "2027-02-28" },
  ],
  cycles: [
    { id: "a", mesocycle_id: "m1", name: "A", start_date: "2027-01-04", end_date: "2027-01-24" },
    { id: "b", mesocycle_id: "m1", name: "B", start_date: "2027-01-25", end_date: "2027-02-14" },
    { id: "c", mesocycle_id: "m2", name: "C", start_date: "2027-02-15", end_date: "2027-02-28" },
  ],
  microcycles: [
    { id: "b3", cycle_id: "b", start_date: "2027-02-08", end_date: "2027-02-14", is_deload: true },
  ],
};
const none: GlanceTree = { macrocycles: [], mesocycles: [], cycles: [], microcycles: [] };

describe("glanceRange", () => {
  it("préparation du jour, jusqu'à sa date de fin", () => {
    expect(glanceRange(tree, "2027-01-13", "prep")).toMatchObject({ label: "Prépa", from: "2027-01-04", to: "2027-02-28", weeks: 8 });
    expect(glanceRange(tree, "2027-01-27", "cycle")).toMatchObject({ label: "B", from: "2027-01-25", weeks: 3 });
  });
  it("rien en cours : la prochaine ; rien du tout : deux semaines", () => {
    expect(glanceRange(tree, "2026-12-29", "prep")).toMatchObject({ label: "Prépa", weeks: 8 });
    expect(glanceRange(none, "2026-12-29", "prep")).toMatchObject({ from: "2026-12-28", to: "2027-01-10", weeks: 2, fallback: true });
  });
  it("très longue préparation : bornée, avec la semaine en cours", () => {
    const long = { ...none, macrocycles: [{ id: "x", name: "2 ans", start_date: "2025-01-06", end_date: "2027-12-26" }] };
    const r = glanceRange(long, "2026-12-29", "prep");
    expect(r.weeks).toBe(53);
    expect(r.from <= "2026-12-28" && r.to >= "2027-01-03").toBe(true);
  });
});

describe("glanceWeeks", () => {
  const range = glanceRange(tree, "2027-01-13", "prep");
  const { weeks, blocks } = glanceWeeks(tree, range, [
    { id: "t", label: "Test VC", day: "2027-02-10", kind: "test" },
    { id: "r", label: "HYROX", day: "2027-02-27", kind: "competition" },
  ], "2027-01-13");

  it("une accolade par bloc, rang remis à 1", () => {
    expect(blocks.map((b) => [b.name, b.at, b.span])).toEqual([["A", 0, 3], ["B", 3, 3], ["C", 6, 2]]);
    expect(weeks.map((w) => w.rank)).toEqual([1, 2, 3, 1, 2, 3, 1, 2]);
  });
  it("mise en route, charge, tests + décharge, course", () => {
    expect(weeks.map((w) => w.kinds)).toEqual([["start"], ["load"], ["load"], ["load"], ["load"], ["test", "deload"], ["load"], ["race"]]);
    expect(weeks.findIndex((w) => w.isCurrent)).toBe(1);
  });
  it("semaine vide entre deux cycles d'un méso : pas de bloc", () => {
    const gap = { ...tree, cycles: tree.cycles.filter((c) => c.id !== "b") };
    const g = glanceWeeks(gap, range, [], "2027-01-13");
    expect(g.blocks.map((b) => [b.name, b.span])).toEqual([["A", 3], ["", 3], ["C", 2]]);
  });
  it("sans bloc : aucune étiquette", () => {
    const g = glanceWeeks(none, glanceRange(none, "2026-12-29", "prep"), [], "2026-12-29");
    expect(g.weeks.map((w) => w.kinds)).toEqual([[], []]);
    expect(g.blocks).toEqual([{ id: null, level: null, name: "", at: 0, span: 2 }]);
  });
});

describe("glancePlan", () => {
  const s = (o: Partial<SessionLoad>): SessionLoad => ({ id: "x", day: "2027-01-04", label: "", focus: "endurance", planned: null, done: null, ...o });
  it("volumes par type, zones, séance jalon hors footing et muscu", () => {
    const p = glancePlan([
      s({ id: "footing", planned: 90, plannedMinutes: [90, 0, 0] }),
      s({ id: "seuil", planned: 80, plannedMinutes: [20, 30, 0] }),
      s({ id: "force", focus: "strength", planned: 120 }),
    ]);
    expect(p).toMatchObject({ minutes: [110, 30, 0], volume: { endurance: 170, mixed: 0, strength: 120 }, points: 290 });
    expect(p.key?.id).toBe("seuil");
  });
  it("rien de chiffrable : null, jamais 0", () => {
    expect(glancePlan([s({})])).toMatchObject({ minutes: null, points: null, key: null });
  });
});

describe("planBlockShift", () => {
  it("bloc à venir +1 : les suivants et les parents suivent, le dernier est écrit d'abord", () => {
    const r = planBlockShift(tree, "b", 1, "2027-01-13");
    if (r.ok === false) throw new Error(r.reason);
    expect(r).toMatchObject({ mode: "move", followers: 1 });
    expect(r.cycles.map((c) => [c.id, c.start, c.end, c.deloadRanks])).toEqual([
      ["c", "2027-02-22", "2027-03-07", []], ["b", "2027-02-01", "2027-02-21", [3]],
    ]);
    expect(r.parents).toEqual([
      { level: "mesocycles", id: "m1", start: "2027-01-04", end: "2027-02-21" },
      { level: "mesocycles", id: "m2", start: "2027-02-22", end: "2027-03-07" },
      { level: "macrocycles", id: "ma", start: "2027-01-04", end: "2027-03-07" },
    ]);
  });
  it("bloc commencé : garde son début, s'allonge", () => {
    const r = planBlockShift(tree, "a", 1, "2027-01-13");
    if (r.ok === false) throw new Error(r.reason);
    expect(r).toMatchObject({ mode: "extend", followers: 2 });
    expect(r.cycles.at(-1)).toMatchObject({ id: "a", start: "2027-01-04", end: "2027-01-31" });
  });
  it("bloc commencé raccourci : méso et suivants avancent sans se chevaucher", () => {
    const r = planBlockShift(tree, "a", -1, "2027-01-13");
    if (r.ok === false) throw new Error(r.reason);
    expect(r.cycles[0]).toMatchObject({ id: "a", end: "2027-01-17" });
    expect(r.parents).toEqual([
      { level: "mesocycles", id: "m1", start: "2027-01-04", end: "2027-02-07" },
      { level: "mesocycles", id: "m2", start: "2027-02-08", end: "2027-02-21" },
    ]);
  });
  it("refus : semaine prise, bloc terminé, semaine en cours perdue", () => {
    expect(planBlockShift(tree, "b", -1, "2027-01-13")).toEqual({ ok: false, reason: "« A » occupe déjà cette semaine." });
    expect(planBlockShift(tree, "a", 1, "2027-02-02").ok).toBe(false);
    expect(planBlockShift(tree, "a", -1, "2027-01-20").ok).toBe(false);
  });
});
