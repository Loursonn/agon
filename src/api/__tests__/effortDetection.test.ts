import { describe, it, expect, afterEach } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import {
  countEffortAsTest, detectActivityEfforts, detectRecentEfforts, ignoreEffort, listEffortDecisions,
} from "@/api/effortDetection";

afterEach(() => setDbForTests(null));

/** Série à 1 Hz : 10 min de footing à 3 m/s puis 3 min à 5 m/s puis 5 min à 3 m/s. */
function streamRow(activityId: string) {
  const t: number[] = [];
  const dist: number[] = [];
  let d = 0;
  const segs: Array<[number, number]> = [[600, 3], [180, 5], [300, 3]];
  let s = 0;
  for (const [dur, v] of segs) for (let i = 0; i < dur; i++) { s++; d += v; t.push(s); dist.push(d); }
  return { activity_id: activityId, t, timer: null, dist, speed: null, watch_laps: [] };
}

function withAuth<T extends object>(db: T) {
  return { ...db, auth: { getSession: async () => ({ data: { session: { user: { id: "coach1" } } } }) } };
}

describe("détection des efforts", () => {
  it("trouve le 3 min dans la série d'une activité", async () => {
    const { db } = fakeDb({ activity_streams: [streamRow("a1")] });
    setDbForTests(db);
    const efforts = await detectActivityEfforts("a1");
    const e3 = efforts.find((e) => e.durationS === 180)!;
    expect(e3.speedMs).toBeCloseTo(5, 2);
    expect(efforts.some((e) => e.durationS === 720)).toBe(true);
  });

  it("une activité sans série ne donne rien", async () => {
    const { db } = fakeDb({ activity_streams: [] });
    setDbForTests(db);
    expect(await detectActivityEfforts("zz")).toEqual([]);
  });

  it("se rabat sur les tours de la montre quand la série n'a ni distance ni vitesse", async () => {
    const { db } = fakeDb({
      activity_streams: [{
        activity_id: "a2", t: [0, 1], timer: null, dist: null, speed: null,
        watch_laps: [{ startS: 0, endS: 181, trigger: "manual", intensity: null, watch: { timerS: 180, distanceM: 900 } }],
      }],
    });
    setDbForTests(db);
    const e = (await detectActivityEfforts("a2")).find((x) => x.durationS === 180)!;
    expect(e.source).toBe("laps");
    expect(e.speedMs).toBeCloseTo(5, 3);
  });

  it("ne lit que les séances de course récentes", async () => {
    const { db } = fakeDb({
      provider_activities: [
        { id: "a1", athlete_id: "x", local_date: "2026-12-10", sport: "running", title: "Sortie", duration_s: 1100 },
        { id: "v1", athlete_id: "x", local_date: "2026-12-11", sport: "cycling", title: "Vélo", duration_s: 3000 },
        { id: "old", athlete_id: "x", local_date: "2026-01-01", sport: "running", title: "Ancienne", duration_s: 1100 },
        { id: "other", athlete_id: "y", local_date: "2026-12-10", sport: "running", title: "Autre", duration_s: 1100 },
      ],
      activity_streams: [streamRow("a1"), streamRow("v1"), streamRow("old"), streamRow("other")],
    });
    setDbForTests(db);
    const out = await detectRecentEfforts("x", "2026-11-01");
    expect(out.map((a) => a.id)).toEqual(["a1"]);
  });
});

describe("décisions du coach", () => {
  it("« Ignorer » mémorise le refus", async () => {
    const { db, tables } = fakeDb({ cs_effort_decisions: [] });
    setDbForTests(withAuth(db));
    await ignoreEffort("x", "a1", 180);
    expect(tables.cs_effort_decisions).toHaveLength(1);
    expect(tables.cs_effort_decisions[0]).toMatchObject({ activity_id: "a1", duration_s: 180, decision: "ignored", decided_by: "coach1" });
    expect(await listEffortDecisions("x")).toEqual([{ activityId: "a1", durationS: 180, decision: "ignored" }]);
  });

  it("« Compter comme test » crée le résultat Course 3 min avec la distance, puis mémorise", async () => {
    let saved: Record<string, unknown> | null = null;
    const { db, tables } = fakeDb(
      { test_variables: [{ id: "v-dist", test_definition_id: "00000000-0000-0000-0000-0000000000e6", key: "distance_m" }], cs_effort_decisions: [] },
      undefined,
      { save_athlete_test_result: (args) => { saved = args; return "res1"; } },
    );
    setDbForTests(withAuth(db));
    const id = await countEffortAsTest({ athleteId: "x", activityId: "a1", durationS: 180, day: "2026-12-10", distanceM: 912.4, title: "Sortie" });
    expect(id).toBe("res1");
    expect(saved).toMatchObject({
      p_athlete: "x", p_definition: "00000000-0000-0000-0000-0000000000e6", p_performed_at: "2026-12-10", p_values: { "v-dist": 912 },
    });
    expect(tables.cs_effort_decisions[0]).toMatchObject({ activity_id: "a1", duration_s: 180, decision: "counted", result_id: "res1" });
  });

  it("refuse une durée sans test", async () => {
    await expect(countEffortAsTest({ athleteId: "x", activityId: "a", durationS: 300, day: "2026-12-10", distanceM: 1000 })).rejects.toThrow();
  });
});
