import { describe, expect, it } from "vitest";
import { emptyStream, type WatchLap, type WatchLapValues } from "../activityFiles/stream";
import { lapMetrics, matchingWatchLap } from "../domain/lapMetrics";
import { buildActivityDetail } from "../../../../src/lib/activityDetail";
import { lapsForActivity, type ExpectedBlock } from "../domain/hyroxLaps";

/** Données fictives. Les valeurs « montre » diffèrent exprès de celles de la série. */
const values = (timerS: number, avgHr: number): WatchLapValues => ({
  timerS, elapsedS: timerS, distanceM: 12, avgSpeed: null, maxSpeed: null, avgHr, maxHr: avgHr + 5,
  avgCadence: null, maxCadence: null, ascentM: null, descentM: null, avgPower: null, maxPower: null,
});

const lap = (startS: number, endS: number, watch: WatchLapValues | null = null, intensity: string | null = null): WatchLap =>
  ({ startS, endS, trigger: "manual", intensity, watch });

function stream(n: number) {
  const s = emptyStream();
  s.t = Array.from({ length: n }, (_, i) => i);
  s.hr = s.t.map(() => 120);
  return s;
}

describe("tour de station avec distance prévue", () => {
  it("garde le temps et la FC de la montre, seule la distance vient de la séance", () => {
    const m = lapMetrics(
      stream(120),
      { startS: 0, endS: 90, distanceOverrideM: 50, isStation: true },
      { sport: "hyrox", bounds: null, watchLaps: [lap(0, 90, values(87, 165))] },
    );
    expect(m.durationS).toBe(87);
    expect(m.avgHr).toBe(165);
    expect(m.maxHr).toBe(170);
    expect(m.distanceM).toBe(50);
    expect(m.source).toBe("watch");
  });

  it("distance tapée sur une course : allure sur la distance tapée, temps de la montre", () => {
    const m = lapMetrics(
      stream(120),
      { startS: 0, endS: 90, distanceOverrideM: 400 },
      { sport: "running", bounds: null, watchLaps: [lap(0, 90, values(80, 150))] },
    );
    expect(m.durationS).toBe(80);
    expect(m.distanceM).toBe(400);
    expect(m.avgPaceSPerKm).toBe(200);
  });
});

describe("tours très courts", () => {
  it("chaque tour prend ses propres valeurs, pas celles du voisin", () => {
    const laps = [lap(10, 11, values(1, 100)), lap(10, 12, values(2, 140))];
    expect(matchingWatchLap({ startS: 10, endS: 12 }, laps)?.avgHr).toBe(140);
  });
});

describe("noms d'après la séance prévue", () => {
  const block = (ref: string, kind: "run" | "rest"): ExpectedBlock =>
    ({ ref, kind, name: kind === "rest" ? "Récup" : "Course", exerciseId: null, distanceM: null, reps: null, loadKg: null, durationS: null });
  const blocks = [block("a", "run"), block("r1", "rest"), block("b", "run"), block("r2", "rest"), block("c", "run")];

  it("la montre a des récups : un nom d'effort n'est jamais posé sur une récup", () => {
    const laps = [lap(0, 300, null, "warmup"), lap(300, 390, null, "active"), lap(390, 450, null, "rest")];
    const r = lapsForActivity(laps, blocks);
    expect(r.named).toBe(false);
    expect(r.laps.map((l) => l.name)).toEqual([null, null, null]);
  });

  it("aucune récup sur la montre : efforts nommés comme avant", () => {
    const laps = [lap(0, 300, null, "active"), lap(300, 390, null, "active"), lap(390, 450, null, "active")];
    expect(lapsForActivity(laps, blocks).named).toBe(true);
  });
});

describe("écran de la séance liée à une séance prévue", () => {
  const block = (ref: string, kind: "run" | "station" | "rest", distanceM: number | null = null): ExpectedBlock =>
    ({ ref, kind, name: ref, exerciseId: null, distanceM, reps: null, loadKg: null, durationS: null });
  const build = (watch: WatchLap[], blocks: ExpectedBlock[]) => buildActivityDetail({
    activity: { sport: "hyrox", source: "garmin", deviceName: null } as never,
    stream: stream(500),
    bounds: null,
    watchLaps: watch,
    laps: watch.map((w, i) => ({
      startS: w.startS, endS: w.endS, name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null,
      reps: null, loadKg: null, origin: "watch", status: "validated", needsReview: false, position: i,
    })) as never,
    lapsVersion: 1,
    lapsEdited: false,
    sets: [],
    link: null,
    plannedBlocks: blocks,
  });

  it("tour de station nommé d'après la séance : temps et FC restent ceux de la montre", () => {
    const d = build([lap(0, 90, values(87, 165))], [block("sled", "station", 50)]);
    expect(d.laps[0].name).toBe("sled");
    expect(d.laps[0].metrics.durationS).toBe(87);
    expect(d.laps[0].metrics.avgHr).toBe(165);
    expect(d.laps[0].metrics.distanceM).toBe(50);
  });

  it("récups enregistrées par la montre : aucun nom décalé à l'écran", () => {
    const d = build(
      [lap(0, 300, null, "warmup"), lap(300, 390, null, "active"), lap(390, 450, null, "rest")],
      [block("a", "run"), block("r1", "rest"), block("b", "run"), block("r2", "rest"), block("c", "run")],
    );
    expect(d.lapsNamedFromPlan).toBe(false);
    expect(d.laps.map((l) => l.name)).toEqual([null, null, null]);
  });
});
