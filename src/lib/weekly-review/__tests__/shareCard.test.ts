import { describe, expect, it } from "vitest";
import type { WeekSummary } from "..";
import { bigDuration, shareCardData, shareChips, shareWeekLabel, tileDuration } from "../shareCard";

const base: WeekSummary = {
  weekStart: "2026-12-07",
  sessions: { done: 6, planned: 7 },
  durationMin: 510,
  distanceKm: 73.2,
  runKm: 38.2,
  bikeKm: 28,
  sports: [
    { sport: "course", minutes: 270, km: 38.2 },
    { sport: "muscu", minutes: 120, km: null },
    { sport: "velo", minutes: 60, km: 28 },
    { sport: "rameur", minutes: 40, km: 7 },
    { sport: "rando", minutes: 20, km: null },
  ],
  rpeAvg: 6.4,
  hardest: null,
  wellness: { days: 0, items: { fatigue: null, sommeil: null, stress: null, energie: null, doms: null }, envie: null, painMax: null, sickDays: 0 },
};

describe("image de partage", () => {
  it("semaine et durées", () => {
    expect(shareWeekLabel("2026-12-07")).toBe("7 → 13 DÉC.");
    expect(shareWeekLabel("2026-11-30")).toBe("30 NOV. → 6 DÉC.");
    expect(bigDuration(450)).toBe("7H30");
    expect(bigDuration(120)).toBe("2H");
    expect(bigDuration(45)).toBe("45 MIN");
    expect(tileDuration(65)).toBe("1 h 05");
  });

  it("détail : une case par sport, durée et km", () => {
    const d = shareCardData(base);
    expect(d.label).toBe("MA SEMAINE · 7 → 13 DÉC.");
    expect(d.big).toBe("8H30");
    expect(d.rest).toBe("6 séances · RPE 6,4");
    expect(d.chips.map((c) => `${c.label} ${c.value}`)).toEqual([
      "Course 4 h 30 · 38,2 km", "Muscu 2 h", "Vélo 1 h · 28 km", "Rameur 40 min · 7 km", "Rando 20 min",
    ]);
  });

  it("sports portés regroupés : un seul total, sans km", () => {
    expect(shareChips(base.sports, "group").map((c) => `${c.label} ${c.value}`)).toEqual([
      "Course 4 h 30 · 38,2 km", "Muscu 2 h", "Sports portés 2 h",
    ]);
  });

  it("mesure absente : rien d'affiché, jamais 0", () => {
    const d = shareCardData({ ...base, durationMin: null, sports: [], runKm: null, bikeKm: null, rpeAvg: null, sessions: { done: 1, planned: 3 } });
    expect(d.big).toBe("1 SÉANCE");
    expect(d.rest).toBe("");
    expect(d.chips).toEqual([]);
  });

  it("bilan ancien (sans temps par sport) : la distance totale", () => {
    const { runKm: _r, bikeKm: _b, sports: _s, ...old } = base;
    expect(shareCardData(old).rest).toBe("6 séances · RPE 6,4 · 73,2 km");
  });
});
