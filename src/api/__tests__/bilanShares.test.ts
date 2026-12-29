import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import type { Bilan } from "@shared/domain/bilan";
import { bilanPeriod, computeBilan, type BilanInput } from "@shared/domain/bilan";
import { runPlanContextFromRefs } from "@shared/domain/plannedRunKm";
import { listBilanShares, shareBilan, unshareBilan } from "../bilanShares";
import { setDbForTests } from "../client";

const p = bilanPeriod("2026-11-30", "2026-12-27", null);
if (p.ok === false) throw new Error(p.error);
const bilan: Bilan = computeBilan({
  period: p.period, today: "2026-12-29", coachingStart: null, workouts: [], energy: [], program: [], occurrenceLogs: [], tests: [], competitions: [],
  excuses: {}, wellness: [], sleepTargetH: null, reviewsEnabled: false, reviews: [], coachReplies: [],
  habits: { enabled: false, list: [], logs: [] }, nutrition: null, records: [], testResults: [], runContext: runPlanContextFromRefs(null),
} as BilanInput);

afterEach(() => setDbForTests(null));

describe("bilans partagés", () => {
  it("partage, puis partager à nouveau remplace et redevient « non lu »", async () => {
    const { db, tables } = fakeDb({ bilan_shares: [] });
    setDbForTests(db);
    await shareBilan({ athleteId: "a", coachId: "c", views: { bilan, declared: bilan }, message: "  Bravo " });
    expect(tables.bilan_shares).toHaveLength(1);
    expect(tables.bilan_shares[0]).toMatchObject({ from_day: "2026-11-30", to_day: "2026-12-27", message: "Bravo", shared_by: "c" });
    expect(tables.bilan_shares[0].payload_declared).not.toBeNull();
    tables.bilan_shares[0].id = "s1";
    tables.bilan_shares[0].seen_at = "2026-12-29T10:00:00Z";
    await shareBilan({ athleteId: "a", coachId: "c", views: { bilan, declared: null }, message: "" });
    expect(tables.bilan_shares).toHaveLength(1);
    expect(tables.bilan_shares[0]).toMatchObject({ message: null, seen_at: null, payload_declared: null });
    const [s] = await listBilanShares("a");
    expect(s).toMatchObject({ from: "2026-11-30", to: "2026-12-27", seenAt: null });
    expect(s.bilan.version).toBe(1);
    await unshareBilan(s.id);
    expect(tables.bilan_shares).toHaveLength(0);
  });

  it("une lecture en panne lève, elle ne dit pas « aucun bilan »", async () => {
    const { db } = fakeDb({ bilan_shares: [] }, { table: "bilan_shares", op: "select" });
    setDbForTests(db);
    await expect(listBilanShares("a")).rejects.toThrow("Lecture des bilans partagés impossible");
  });
});
