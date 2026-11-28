import { describe, expect, it } from "vitest";
import { addDays } from "../dates.ts";
import {
  ackRefOf, cycleAttention, cycleDayNumber, cycleLengths, femaleAlerts, lastPeriodStart, periodEpisodes,
  readCycleDay, readIntakeRow, type CycleDay, type FemaleIntake, type MoodDay,
} from "../cycle.ts";

const T = "2026-11-28";
const d = (day: string, bleeding: number | null, symptoms: number | null = null, tags: string[] = []): CycleDay =>
  readCycleDay({ day, bleeding, symptoms, tags })!;

/** Règles de `len` jours à partir de `start`. */
function period(start: string, len = 5, heavy = 0): CycleDay[] {
  return Array.from({ length: len }, (_, i) => d(addDays(start, i), i < heavy ? 4 : 3));
}

const intake = (over: Partial<FemaleIntake> = {}): FemaleIntake => ({
  id: "i1", createdAt: "2026-11-01T08:00:00Z", hormonal: false, regularity: "regular", lastPeriodStart: null,
  usualCycleDays: 29, painfulPeriods: false, heavyBleeding: false, intermenstrual: false, urinaryLeaks: "never",
  pelvicHeaviness: false, ...over,
});

describe("lecture", () => {
  it("garde les puces connues, sans doublon, et refuse une saisie vide", () => {
    expect(readCycleDay({ day: T, bleeding: 2, symptoms: 9, tags: ["mood", "x", "mood", "cramps"] })).toEqual({
      day: T, bleeding: 2, symptoms: null, tags: ["cramps", "mood"],
    });
    expect(readCycleDay({ day: T, bleeding: null, symptoms: null, tags: [] })).toBeNull();
    expect(readCycleDay({ day: "20261128", bleeding: 1 })).toBeNull();
  });
  it("lit le bilan", () => {
    expect(readIntakeRow({ id: "a", hormonal: true, regularity: "none", urinary_leaks: "often", last_period_start: "2026-11-01" }))
      .toMatchObject({ hormonal: true, regularity: "none", urinaryLeaks: "often", lastPeriodStart: "2026-11-01" });
    expect(readIntakeRow({ id: "a", hormonal: true, regularity: "souvent" })).toBeNull();
  });
});

describe("règles et cycles", () => {
  it("regroupe les jours de règles, un jour manquant ou à traces ne coupe pas", () => {
    const days = [d("2026-10-01", 3), d("2026-10-02", 4), d("2026-10-03", 1), d("2026-10-04", 2), d("2026-10-10", 1), d("2026-10-29", 3)];
    const eps = periodEpisodes(days);
    expect(eps.map((e) => [e.start, e.days, e.heavyDays])).toEqual([["2026-10-01", 4, 1], ["2026-10-29", 1, 0]]);
    expect(cycleLengths(eps)).toEqual([{ start: "2026-10-01", days: 28 }]);
  });
  it("dernier début de règles : saisies, sinon bilan ; jour du cycle", () => {
    expect(lastPeriodStart([], intake({ lastPeriodStart: "2026-11-20" }))).toBe("2026-11-20");
    expect(lastPeriodStart(periodEpisodes(period("2026-11-26")), intake({ lastPeriodStart: "2026-10-28" }))).toBe("2026-11-26");
    expect(cycleDayNumber(T, "2026-11-26")).toBe(3);
    expect(cycleDayNumber(T, null)).toBeNull();
  });
});

describe("point d'attention", () => {
  it("sans habitude : symptômes à 2/5 ou moins", () => {
    expect(cycleAttention([d(T, 3, 2)], T)).toEqual([{ key: "symptoms", text: "Symptômes du cycle gênants (2/5)" }]);
    expect(cycleAttention([d(T, 3, 3)], T)).toEqual([]);
  });
  it("avec habitude : comparé à elle-même (z ≤ −1,5)", () => {
    const habit = Array.from({ length: 10 }, (_, i) => d(addDays(T, -(i + 1)), 0, 4));
    expect(cycleAttention([...habit, d(T, 0, 3)], T)[0].text).toBe("Symptômes du cycle plus marqués que d'habitude (3/5, habitude 4,0)");
    // Une athlète qui a souvent des symptômes à 2 : un 2 n'est pas un signal.
    const usual = Array.from({ length: 10 }, (_, i) => d(addDays(T, -(i + 1)), 0, i % 2 ? 2 : 3));
    expect(cycleAttention([...usual, d(T, 0, 2)], T)).toEqual([]);
  });
  it("hier compte, avant-hier non", () => {
    expect(cycleAttention([d(addDays(T, -1), 3, 1)], T)).toHaveLength(1);
    expect(cycleAttention([d(addDays(T, -2), 3, 1)], T)).toEqual([]);
  });
  it("règles abondantes : signalées sauf si c'est son habitude", () => {
    expect(cycleAttention([d(T, 4)], T)).toEqual([{ key: "heavy", text: "Règles abondantes" }]);
    const usualHeavy = [...period("2026-10-01", 5, 3), ...period("2026-10-29", 5, 3)];
    expect(cycleAttention([...usualHeavy, d(T, 4)], T)).toEqual([]);
    const rarelyHeavy = [...period("2026-10-01", 5), ...period("2026-10-29", 5)];
    expect(cycleAttention([...rarelyHeavy, d(T, 4)], T)[0].text).toBe("Règles plus abondantes que d'habitude");
  });
});

describe("alertes à orienter", () => {
  const keys = (inp: Parameters<typeof femaleAlerts>[0]) => femaleAlerts(inp).map((a) => a.key);

  it("pas de règles depuis 90 jours, sauf contraception hormonale", () => {
    const days = period("2026-08-20");
    expect(keys({ today: T, days, intake: intake(), wellness: [] })).toEqual(["no_period"]);
    expect(keys({ today: T, days, intake: intake({ hormonal: true }), wellness: [] })).toEqual([]);
    expect(keys({ today: T, days: period("2026-11-01"), intake: intake(), wellness: [] })).toEqual([]);
    // Sans bilan, pas de conclusion sur l'absence de règles.
    expect(keys({ today: T, days, intake: null, wellness: [] })).toEqual([]);
    expect(keys({ today: T, days: [], intake: intake({ regularity: "none" }), wellness: [] })).toEqual(["no_period"]);
  });
  it("deux cycles de suite hors de 24-38 jours", () => {
    const days = [...period("2026-08-01"), ...period("2026-09-15"), ...period("2026-10-30")];
    expect(femaleAlerts({ today: T, days, intake: intake(), wellness: [] })[0]).toMatchObject({ key: "cycle_length", title: "Cycles de 45 et 45 jours" });
    const one = [...period("2026-08-20"), ...period("2026-09-20"), ...period("2026-11-01")];
    expect(keys({ today: T, days: one, intake: intake(), wellness: [] })).toEqual([]);
  });
  it("règles de plus de 8 jours", () => {
    expect(keys({ today: T, days: period("2026-11-10", 10), intake: intake(), wellness: [] })).toEqual(["long_period"]);
  });
  it("énergie et envie sous l'habitude depuis 3 semaines", () => {
    const w: MoodDay[] = [];
    for (let i = 0; i < 84; i++) {
      const day = addDays(T, -i);
      const low = i < 21;
      w.push({ day, energie: low ? 3 : i % 2 ? 4 : 5, envie: low ? 3 : i % 2 ? 4 : 5 });
    }
    expect(keys({ today: T, days: [], intake: null, wellness: w })).toEqual(["energy_drop"]);
    const ok = w.map((x) => ({ ...x, envie: 4 }));
    expect(keys({ today: T, days: [], intake: null, wellness: ok })).toEqual([]);
  });
  it("fuite urinaire saisie, sinon celle du bilan ; signes du bilan", () => {
    expect(femaleAlerts({ today: T, days: [d("2026-11-20", null, null, ["leak"])], intake: null, wellness: [] })[0])
      .toMatchObject({ key: "leak", ref: "2026-11", level: "kine" });
    expect(femaleAlerts({ today: T, days: [], intake: intake({ urinaryLeaks: "sometimes", painfulPeriods: true }), wellness: [] })
      .map((a) => [a.key, a.ref])).toEqual([["leak", "intake:i1"], ["intake_signs", "intake:i1"]]);
  });
  it("« C'est fait » vaut pour l'épisode ; la baisse d'énergie revient après 28 jours", () => {
    const days = period("2026-08-20");
    const [a] = femaleAlerts({ today: T, days, intake: intake(), wellness: [] });
    expect(keys({ today: T, days, intake: intake(), wellness: [], acks: [{ key: "no_period", ref: ackRefOf(a, T), ackedAt: `${T}T09:00:00Z` }] })).toEqual([]);
    const w: MoodDay[] = Array.from({ length: 84 }, (_, i) => ({ day: addDays(T, -i), energie: i < 21 ? 3 : 5 - (i % 2), envie: i < 21 ? 3 : 5 - (i % 2) }));
    const ack = (at: string) => [{ key: "energy_drop", ref: at, ackedAt: `${at}T09:00:00Z` }];
    expect(keys({ today: T, days: [], intake: null, wellness: w, acks: ack("2026-11-10") })).toEqual([]);
    expect(keys({ today: T, days: [], intake: null, wellness: w, acks: ack("2026-10-20") })).toEqual(["energy_drop"]);
  });
});
