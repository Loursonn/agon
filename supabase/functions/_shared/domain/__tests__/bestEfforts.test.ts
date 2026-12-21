import { describe, expect, it } from "vitest";
import {
  bestEffortFromLaps,
  bestEffortFromStream,
  bestEfforts,
  isTestOrIntervalTitle,
  effortKey,
  maximalReason,
  pendingProposals,
  proposeEfforts,
} from "../bestEfforts";

/** Série à 1 Hz : segments [durée s, vitesse m/s]. */
function stream(segments: Array<[number, number]>, opts: { skip?: [number, number]; timerPause?: [number, number] } = {}) {
  const t: number[] = [];
  const dist: number[] = [];
  const timer: number[] = [];
  let d = 0;
  let sec = 0;
  let clock = 0;
  for (const [dur, v] of segments) {
    for (let i = 0; i < dur; i++) {
      sec++;
      const paused = opts.timerPause && sec > opts.timerPause[0] && sec <= opts.timerPause[1];
      if (!paused) { clock++; d += v; }
      if (opts.skip && sec > opts.skip[0] && sec <= opts.skip[1]) continue;
      t.push(sec);
      dist.push(d);
      timer.push(clock);
    }
  }
  return { t, dist, timer };
}

describe("bestEffortFromStream", () => {
  it("trouve le bloc rapide au milieu d'un footing", () => {
    const s = stream([[600, 3], [180, 5], [600, 3]]);
    const e = bestEffortFromStream(s, 180)!;
    expect(e.speedMs).toBeCloseTo(5, 3);
    expect(e.distanceM).toBeCloseTo(900, 0);
    expect(e.startS).toBeGreaterThanOrEqual(599);
    expect(e.startS).toBeLessThanOrEqual(601);
  });

  it("12 min : mélange des vitesses sur la fenêtre", () => {
    const s = stream([[300, 3], [720, 4.5], [300, 3]]);
    expect(bestEffortFromStream(s, 720)!.speedMs).toBeCloseTo(4.5, 3);
  });

  it("null si la séance est plus courte que la fenêtre", () => {
    expect(bestEffortFromStream(stream([[100, 4]]), 180)).toBeNull();
  });

  it("écarte une fenêtre avec un trou de série", () => {
    // trou de 30 s au milieu du seul bloc rapide : la meilleure fenêtre valide est ailleurs
    const s = stream([[600, 3], [180, 5], [600, 3]], { skip: [650, 680] });
    const e = bestEffortFromStream(s, 180)!;
    expect(e.speedMs).toBeLessThan(5);
  });

  it("écarte un pic GPS à plus de 30 km/h", () => {
    const s = stream([[200, 3], [1, 40], [200, 3]]);
    const e = bestEffortFromStream(s, 180)!;
    expect(e.speedMs).toBeCloseTo(3, 3);
  });

  it("une vitesse moyenne impossible n'est jamais proposée", () => {
    expect(bestEffortFromStream(stream([[400, 9]]), 180)).toBeNull();
  });

  it("une pause chronomètre ne ralentit pas l'effort (horloge = chrono)", () => {
    const s = stream([[300, 4]], { timerPause: [100, 160] });
    // à l'arrêt le chrono et la distance n'avancent plus : la pause n'abaisse pas la vitesse
    expect(bestEffortFromStream(s, 180)!.speedMs).toBeCloseTo(4, 2);
  });

  it("reconstruit la distance depuis la vitesse si besoin", () => {
    const t = Array.from({ length: 400 }, (_, i) => i);
    const speed = t.map(() => 4);
    const e = bestEffortFromStream({ t, speed }, 180)!;
    expect(e.speedMs).toBeCloseTo(4, 2);
  });

  it("ignore les échantillons sans distance", () => {
    const s = stream([[400, 4]]);
    const dist: Array<number | null> = [...s.dist];
    dist[50] = null;
    dist[51] = null;
    expect(bestEffortFromStream({ t: s.t, dist }, 180)!.speedMs).toBeCloseTo(4, 2);
  });
});

describe("bestEffortFromLaps", () => {
  it("retient un tour de ≈ 3 min", () => {
    const laps = [
      { startS: 0, endS: 600, distanceM: 1800 },
      { startS: 600, endS: 785, distanceM: 925 }, // 185 s à 5 m/s
      { startS: 785, endS: 1385, distanceM: 1800 },
    ];
    const e = bestEffortFromLaps(laps, 180)!;
    expect(e.source).toBe("laps");
    expect(e.speedMs).toBeCloseTo(5, 3);
    expect(e.distanceM).toBeCloseTo(900, 0);
  });

  it("regroupe des tours consécutifs (3 × 2 min = 6 min)", () => {
    const laps = [0, 1, 2].map((i) => ({ startS: i * 120, endS: (i + 1) * 120, distanceM: 120 * 4 }));
    expect(bestEffortFromLaps(laps, 360)!.speedMs).toBeCloseTo(4, 3);
  });

  it("rien si aucun tour n'a la bonne durée", () => {
    expect(bestEffortFromLaps([{ startS: 0, endS: 1000, distanceM: 4000 }], 180)).toBeNull();
  });

  it("n'utilise pas un tour sans distance", () => {
    expect(bestEffortFromLaps([{ startS: 0, endS: 180, distanceM: null }], 180)).toBeNull();
  });
});

describe("bestEfforts", () => {
  it("préfère la série aux tours", () => {
    const s = stream([[1000, 4]]);
    const out = bestEfforts({ stream: s, laps: [{ startS: 0, endS: 180, distanceM: 900 }] });
    expect(out.map((e) => e.source)).toEqual(["stream", "stream", "stream"]);
  });
});

describe("maximalReason", () => {
  it("avec VC : 3 min ≥ 105 %, 12 min ≥ 95 %", () => {
    const cs = 15; // km/h
    expect(maximalReason({ durationS: 180, speedMs: (15.8 / 3.6), csKmh: cs })).toBe("vc");
    expect(maximalReason({ durationS: 180, speedMs: (15.5 / 3.6), csKmh: cs })).toBeNull();
    expect(maximalReason({ durationS: 720, speedMs: (14.4 / 3.6), csKmh: cs })).toBe("vc");
    expect(maximalReason({ durationS: 720, speedMs: (13.5 / 3.6), csKmh: cs })).toBeNull();
  });

  it("sans VC, avec VMA", () => {
    expect(maximalReason({ durationS: 720, speedMs: (15.3 / 3.6), vmaKmh: 18 })).toBe("vma");
    expect(maximalReason({ durationS: 720, speedMs: (12 / 3.6), vmaKmh: 18 })).toBeNull();
  });

  it("sans référence : seulement si la séance est un test / fractionné", () => {
    expect(maximalReason({ durationS: 360, speedMs: 4 })).toBeNull();
    expect(maximalReason({ durationS: 360, speedMs: 4, title: "Test VMA piste" })).toBe("seance_test");
  });

  it("séance marquée : seuil légèrement abaissé", () => {
    expect(maximalReason({ durationS: 360, speedMs: 14.3 / 3.6, csKmh: 15 })).toBeNull();
    expect(maximalReason({ durationS: 360, speedMs: 14.3 / 3.6, csKmh: 15, title: "6x800 fractionné" })).toBe("vc");
  });

  it("repère les titres de test", () => {
    expect(isTestOrIntervalTitle("Footing facile")).toBe(false);
    expect(isTestOrIntervalTitle("6x800m")).toBe(true);
    expect(isTestOrIntervalTitle("Fractionné 30/30")).toBe(true);
    expect(isTestOrIntervalTitle("Test 12 min")).toBe(true);
    expect(isTestOrIntervalTitle(null)).toBe(false);
  });
});

describe("proposeEfforts", () => {
  const act = (sport: string | null, title: string | null, segs: Array<[number, number]>) => ({
    id: "a1", sport, title, localDate: "2026-12-10", stream: stream(segs),
  });

  it("propose le bloc rapide d'une séance de course, pas le footing", () => {
    const out = proposeEfforts(act("running", "Sortie", [[900, 3], [180, 5], [900, 3]]), { csKmh: 15 });
    expect(out.map((e) => e.durationS)).toEqual([180]);
    expect(out[0].reason).toBe("vc");
  });

  it("un footing seul ne donne rien", () => {
    expect(proposeEfforts(act("running", "Footing", [[2400, 3]]), { csKmh: 15, vmaKmh: 18 })).toEqual([]);
  });

  it("pas de proposition hors course à pied", () => {
    expect(proposeEfforts(act("cycling", "Test", [[1000, 8]]), { csKmh: 15 })).toEqual([]);
  });
});

describe("pendingProposals", () => {
  const p = (activityId: string, day: string, durationS: number) =>
    ({ activityId, day, durationS, startS: 0, endS: durationS, distanceM: 900, speedMs: 5, source: "stream", title: null, reason: "vc" }) as const;

  it("retire les efforts tranchés et ceux déjà comptés ce jour-là", () => {
    const out = pendingProposals(
      [p("a", "2026-12-01", 180), p("a", "2026-12-01", 360), p("b", "2026-12-05", 720), p("c", "2026-12-03", 180)],
      new Set([effortKey("a", 180)]),
      [{ day: "2026-12-05", durationS: 720 }],
    );
    expect(out.map((e) => `${e.activityId}${e.durationS}`)).toEqual(["c180", "a360"]);
  });
});
