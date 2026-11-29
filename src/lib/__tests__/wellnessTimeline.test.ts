import { describe, expect, it } from "vitest";
import { addDays } from "@shared/domain/dates";
import type { WellnessEntry, WellnessHistory } from "@shared/domain/wellness";
import { wellnessTimeline } from "../wellnessTimeline";

const entry = (day: string, v: number, extra: Partial<WellnessEntry> = {}): WellnessEntry =>
  ({
    day,
    items: { fatigue: v, sommeil: v, stress: v, energie: v, doms: v },
    sleep: {},
    domsZones: [],
    domsPoints: [],
    domsLevels: {},
    domsWorkout: null,
    envie: v,
    pain: null,
    painLevels: {},
    sick: null,
    ...extra,
  }) as unknown as WellnessEntry;

const TODAY = "2026-11-29"; // dimanche

describe("wellnessTimeline", () => {
  it("7 j : une colonne par jour, douleur et courbatures du jour", () => {
    const d = (i: number) => addDays(TODAY, -i);
    const h: WellnessHistory = {
      [d(2)]: entry(d(2), 4, { pain: 5, painLevels: { genou: 5 } }),
      [d(1)]: entry(d(1), 4, { pain: 6, painLevels: { genou: 6 }, domsLevels: { quadriceps: 2 }, domsWorkout: { id: "00000000-0000-4000-8000-000000000001", name: "Séance A" }, sick: true } as Partial<WellnessEntry>),
    };
    const t = wellnessTimeline(h, TODAY, 7);
    expect(t.mode).toBe("day");
    expect(t.columns).toHaveLength(7);
    expect(t.columns[0].from).toBe(d(6));
    const c = t.columns[5];
    expect(c.pain).toBe(6);
    expect(c.painTone).toBe("red");
    expect(t.columns[4].painTone).toBe("orange");
    expect(c.domsLevel).toBe(2);
    expect(c.domsWorkouts).toEqual(["Séance A"]);
    expect(c.sickDays).toBe(1);
    expect(t.columns[6].pain).toBeNull();
    expect(t.columns[6].score).toBeNull();
  });

  it("alerte quand une question passe nettement sous l'habitude", () => {
    const h: WellnessHistory = {};
    for (let i = 1; i < 28; i++) { const d = addDays(TODAY, -i); h[d] = entry(d, 4); }
    h[TODAY] = entry(TODAY, 4, { items: { fatigue: 4, sommeil: 1, stress: 4, energie: 4, doms: 4 } } as Partial<WellnessEntry>);
    const t = wellnessTimeline(h, TODAY, 7);
    const last = t.columns[6];
    expect(last.alert).toBe("red");
    expect(last.alertTexts[0]).toMatch(/^Qualité du sommeil 1\/5/);
    expect(t.columns[5].alert).toBeNull();
  });

  it("3 mois : 13 semaines lundi → dimanche, douleur max et jours de courbatures", () => {
    const h: WellnessHistory = {
      "2026-11-24": entry("2026-11-24", 3, { pain: 2 }),
      "2026-11-26": entry("2026-11-26", 3, { pain: 7, domsLevels: { mollet: 1 } } as Partial<WellnessEntry>),
      "2026-11-27": entry("2026-11-27", 3, { domsLevels: { mollet: 3 } } as Partial<WellnessEntry>),
    };
    const t = wellnessTimeline(h, TODAY, 90);
    expect(t.mode).toBe("week");
    expect(t.columns).toHaveLength(13);
    const w = t.columns[12];
    expect(w.from).toBe("2026-11-23");
    expect(w.to).toBe("2026-11-29");
    expect(w.entries).toBe(3);
    expect(w.pain).toBe(7);
    expect(w.painTone).toBe("orange");
    expect(w.domsDays).toBe(2);
    expect(w.domsLevel).toBe(3);
    expect(t.columns[0].entries).toBe(0);
    expect(t.columns[0].score).toBeNull();
  });
});
