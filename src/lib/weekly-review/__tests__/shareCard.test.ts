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

const line = (c: { label: string; time: string; km: string | null }) => [c.label, c.time, c.km].filter(Boolean).join(" ");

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
    expect(d.dates).toBe("7 → 13 DÉC.");
    expect(d.big).toBe("8H30");
    expect(d.sportCount).toBe(5);
    expect(shareCardData(base, "group").sportCount).toBe(5);
    expect(d.stats).toEqual([{ label: "SÉANCES", value: "6" }, { label: "RPE MOYEN", value: "6,4" }]);
    expect(d.chips.map(line)).toEqual([
      "Course 4 h 30 38,2 km", "Muscu 2 h", "Vélo 1 h 28 km", "Rameur 40 min 7 km", "Rando 20 min",
    ]);
  });

  it("sports portés regroupés : un seul total, sans km", () => {
    expect(shareChips(base.sports, "group").map(line)).toEqual([
      "Course 4 h 30 38,2 km", "Muscu 2 h", "Sports portés 1 h 40", "Rando 20 min",
    ]);
    expect(shareChips(base.sports, "group").map((c) => c.minutes)).toEqual([270, 120, 100, 20]);
  });

  it("mesure absente : rien d'affiché, jamais 0", () => {
    const d = shareCardData({ ...base, durationMin: null, sports: [], runKm: null, bikeKm: null, rpeAvg: null, sessions: { done: 1, planned: 3 } });
    expect(d.big).toBe("1 SÉANCE");
    expect(d.stats).toEqual([]);
    expect(d.chips).toEqual([]);
  });

  it("bilan ancien (sans temps par sport) : la distance totale", () => {
    const { runKm: _r, bikeKm: _b, sports: _s, ...old } = base;
    expect(shareCardData(old).stats.map((x) => x.value)).toEqual(["6", "6,4", "73,2 km"]);
  });

  it("plus de 6 sports : les plus petits passent dans « Autres »", () => {
    const many = [
      { sport: "course", minutes: 200, km: 30 }, { sport: "velo", minutes: 150, km: 50 },
      { sport: "muscu", minutes: 120, km: null }, { sport: "natation", minutes: 60, km: 2 },
      { sport: "rameur", minutes: 40, km: 7 }, { sport: "ski", minutes: 30, km: 5 },
      { sport: "rando", minutes: 20, km: 4 },
    ] as const;
    const c = shareChips([...many]);
    expect(c).toHaveLength(6);
    expect(line(c[5])).toBe("Autres 50 min");
    expect(c.reduce((a, x) => a + x.minutes, 0)).toBe(620);
  });
});
