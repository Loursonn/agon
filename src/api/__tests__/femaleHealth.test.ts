import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import {
  ackFemaleAlert, defaultCycleSince, getCycleDays, getFemaleAlertAcks, getFemaleIntake, getFemaleTracking,
  saveCycleDay, saveFemaleIntake, setFemaleTracking,
} from "@/api/femaleHealth";

afterEach(() => setDbForTests(null));

describe("api/femaleHealth", () => {
  it("suivi : faux sans ligne, lu sinon ; réglage par RPC", async () => {
    const calls: unknown[] = [];
    setDbForTests(fakeDb({ female_tracking: [{ athlete_id: "a", enabled: true }] }, undefined, {
      set_female_tracking: (args) => { calls.push(args); return args.p_enabled; },
    }).db);
    expect(await getFemaleTracking("a")).toBe(true);
    expect(await getFemaleTracking("b")).toBe(false);
    expect(await setFemaleTracking("b", true)).toBe(true);
    expect(calls).toEqual([{ p_athlete: "b", p_enabled: true }]);
    setDbForTests(fakeDb({}, { table: "female_tracking", op: "select" }).db);
    await expect(getFemaleTracking("a")).rejects.toThrow(/Lecture du suivi de la femme impossible/);
  });

  it("jours du cycle : depuis la borne, illisibles écartés ; enregistrement par RPC", async () => {
    const sent: Record<string, unknown>[] = [];
    setDbForTests(fakeDb({ cycle_days: [
      { athlete_id: "a", day: "2026-11-27", bleeding: 3, symptoms: 2, tags: ["cramps"] },
      { athlete_id: "a", day: "2026-01-01", bleeding: 3, symptoms: null, tags: [] },
      { athlete_id: "b", day: "2026-11-27", bleeding: 1, symptoms: null, tags: [] },
    ] }, undefined, {
      cycle_set_day: (args) => { sent.push(args); return { day: args.p_day, bleeding: args.p_bleeding, symptoms: args.p_symptoms, tags: args.p_tags }; },
    }).db);
    expect(await getCycleDays("a", "2026-06-01")).toEqual([{ day: "2026-11-27", bleeding: 3, symptoms: 2, tags: ["cramps"] }]);
    expect(await saveCycleDay("a", "2026-11-28", { bleeding: 4, symptoms: null, tags: [] })).toMatchObject({ bleeding: 4 });
    expect(sent[0]).toEqual({ p_athlete: "a", p_day: "2026-11-28", p_bleeding: 4, p_symptoms: null, p_tags: [] });
    await expect(saveCycleDay("a", "20261128", { bleeding: 1, symptoms: null, tags: [] })).rejects.toThrow(/jour invalide/);
    expect(defaultCycleSince("2026-11-28")).toBe("2026-06-01");
  });

  it("bilan : le plus récent ; enregistrement en colonnes", async () => {
    let sent: Record<string, unknown> = {};
    setDbForTests(fakeDb({ female_intakes: [
      { id: "old", athlete_id: "a", created_at: "2026-10-01T00:00:00Z", hormonal: true, regularity: "regular" },
      { id: "new", athlete_id: "a", created_at: "2026-11-01T00:00:00Z", hormonal: false, regularity: "irregular" },
    ] }, undefined, {
      female_intake_save: (args) => { sent = args.p_intake as Record<string, unknown>; return { id: "x", ...sent }; },
    }).db);
    expect(await getFemaleIntake("a")).toMatchObject({ id: "new", hormonal: false, regularity: "irregular" });
    expect(await getFemaleIntake("b")).toBeNull();
    const saved = await saveFemaleIntake("a", {
      hormonal: false, regularity: "regular", lastPeriodStart: "2026-11-26", usualCycleDays: 29,
      painfulPeriods: false, heavyBleeding: true, intermenstrual: false, urinaryLeaks: "sometimes", pelvicHeaviness: false,
    });
    expect(sent).toMatchObject({ last_period_start: "2026-11-26", usual_cycle_days: 29, heavy_bleeding: true, urinary_leaks: "sometimes" });
    expect(saved).toMatchObject({ id: "x", heavyBleeding: true, urinaryLeaks: "sometimes" });
  });

  it("« C'est fait » : lecture et écriture", async () => {
    const sent: unknown[] = [];
    setDbForTests(fakeDb({ female_alert_acks: [{ athlete_id: "a", alert_key: "leak", ref: "2026-11", acked_at: "2026-11-28T09:00:00Z" }] }, undefined, {
      female_alert_ack: (args) => { sent.push(args); return true; },
    }).db);
    expect(await getFemaleAlertAcks("a")).toEqual([{ key: "leak", ref: "2026-11", ackedAt: "2026-11-28T09:00:00Z" }]);
    await ackFemaleAlert("a", "no_period", "2026-08-20");
    expect(sent).toEqual([{ p_athlete: "a", p_key: "no_period", p_ref: "2026-08-20" }]);
  });
});
