/**
 * Fractionné 20 × 100 m avec récup, fait avec une séance Garmin : à
 * l'ouverture, les tours affichés sont ceux de la montre (efforts ET récups,
 * dans l'ordre, distance / durée / allure / FC du tour d'origine), même quand
 * leur nombre ne colle pas à la séance prévue. Signalé par Hugo le 13/12 :
 * Agon redécoupait d'office d'après le plan, sans les récups, avec des 100 m
 * répartis au prorata.
 */
import { describe, expect, it } from "vitest";
import { STREAM_MEASURES, type ActivityStream, type WatchLap } from "@shared/activityFiles/stream";
import { flattenPlannedSession, type PlanStep } from "@shared/domain/hyroxLaps";
import {
  autoProposalLaps,
  buildActivityDetail,
  phaseFromIntensity,
  proposeDetailLaps,
  withWatchPhases,
  type DetailLap,
} from "@/lib/activityDetail";

const iv = (id: string, role: string, duration: { kind: "time" | "distance"; value: number }) =>
  ({ type: "interval", id, role, duration }) as PlanStep;

/** Séance prévue : échauffement 10', 20 × 100 m récup 1' (entre), retour au calme 5'. */
const plan = flattenPlannedSession({
  intervals: [
    iv("wu", "warmup", { kind: "time", value: 600 }),
    {
      type: "group", id: "g", role: "work", repeat: 20,
      children: [iv("w", "work", { kind: "distance", value: 100 })],
      rest_between: iv("r", "recovery", { kind: "time", value: 60 }),
    },
    iv("cd", "cooldown", { kind: "time", value: 300 }),
  ],
});

type Phase = { s: number; speed: number; intensity: string; hr: number };

/** Ce que la montre enregistre : une phase = un tour, vitesse constante. */
function record(phases: Phase[]) {
  const stream = Object.fromEntries(STREAM_MEASURES.map((k) => [k, null])) as unknown as ActivityStream;
  const t: number[] = [];
  const speed: number[] = [];
  const dist: number[] = [];
  const hr: number[] = [];
  const laps: WatchLap[] = [];
  let at = 0;
  let d = 0;
  for (const p of phases) {
    const startS = at;
    const d0 = d;
    for (let i = 0; i < p.s; i++) {
      t.push(at);
      speed.push(p.speed);
      dist.push(d);
      hr.push(p.hr);
      at += 1;
      d += p.speed;
    }
    laps.push({
      startS, endS: at, trigger: "session_end", intensity: p.intensity,
      watch: {
        timerS: p.s, elapsedS: p.s, distanceM: Math.round(d - d0), avgSpeed: p.speed, maxSpeed: p.speed,
        avgHr: p.hr, maxHr: p.hr, avgCadence: null, maxCadence: null, avgPower: null, maxPower: null,
        ascentM: null, descentM: null, minAltM: null, maxAltM: null,
      },
    });
  }
  return { stream: { ...stream, t, timer: [...t], speed, dist, hr }, laps };
}

/** Récup trottinée (2,5 m/s) ou marchée (1,2 m/s) ; `extraRest` : récup aussi après le dernier 100 m. */
function session({ recoverySpeed, extraRest }: { recoverySpeed: number; extraRest: boolean }) {
  const phases: Phase[] = [{ s: 600, speed: 3, intensity: "warmup", hr: 140 }];
  for (let i = 0; i < 20; i++) {
    phases.push({ s: 18, speed: 100 / 18, intensity: "active", hr: 175 });
    if (i < 19 || extraRest) phases.push({ s: 60, speed: recoverySpeed, intensity: "rest", hr: 150 });
  }
  phases.push({ s: 300, speed: 2.8, intensity: "cooldown", hr: 135 });
  return record(phases);
}

function detailOf({ stream, laps }: ReturnType<typeof session>, lapRows?: DetailLap[]) {
  const rows: DetailLap[] = lapRows ?? laps.map((l) => ({
    startS: l.startS, endS: l.endS, name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null,
    reps: null, loadKg: null, origin: "watch", status: "validated", needsReview: false,
  }));
  return buildActivityDetail({
    activity: { id: "a", athleteId: "x", source: "garmin", sport: "running", startedAt: "2026-12-12T08:00:00Z", localDate: "2026-12-12", deviceName: "Forerunner 265" },
    stream, watchLaps: laps, laps: rows, lapsVersion: 1, lapsEdited: false, sets: [], bounds: null,
    link: { id: "l", plannedKind: "energy", plannedId: "p", status: "auto", plannedName: "VO2 20 × 100 m" },
    plannedBlocks: plan,
  });
}

describe("fractionné 20 × 100 m : tours comme la montre les présente", () => {
  it("la séance prévue compte 41 tours : échauffement, 20 efforts, 19 récups, retour au calme", () => {
    expect(plan).toHaveLength(41);
    expect(plan.filter((b) => b.kind === "rest")).toHaveLength(19);
  });

  it("un tour de plus que prévu (récup après le dernier 100 m) : les 42 tours Garmin, récups comprises, valeurs de la montre", () => {
    const d = detailOf(session({ recoverySpeed: 2.5, extraRest: true }));
    expect(d.lapsNamedFromPlan).toBe(false);
    expect(autoProposalLaps(d)).toBeNull(); // plus de redécoupage d'office
    expect(d.laps).toHaveLength(42);
    expect(d.laps.map((l) => l.lapType)).toEqual([
      "warmup",
      ...Array.from({ length: 20 }, () => ["work", "recovery"]).flat(),
      "cooldown",
    ]);
    const efforts = d.laps.filter((l) => l.lapType === "work");
    expect(efforts).toHaveLength(20);
    for (const l of efforts) {
      expect(l.metrics.distanceM).toBe(100);
      expect(l.metrics.durationS).toBe(18);
      expect(l.metrics.avgPaceSPerKm).toBeCloseTo(180, 0);
      expect(l.metrics.avgHr).toBe(175);
    }
    const rests = d.laps.filter((l) => l.lapType === "recovery");
    expect(rests).toHaveLength(20);
    expect(rests[0].metrics).toMatchObject({ durationS: 60, distanceM: 150, avgHr: 150 });
  });

  it("autant de tours que prévu : mêmes bornes que Garmin, nommés d'après la séance (récups comprises)", () => {
    const d = detailOf(session({ recoverySpeed: 2.5, extraRest: false }));
    expect(d.lapsNamedFromPlan).toBe(true);
    expect(autoProposalLaps(d)).toBeNull();
    expect(d.laps).toHaveLength(41);
    expect(d.laps.map((l) => [l.startS, l.endS])).toEqual(session({ recoverySpeed: 2.5, extraRest: false }).laps.map((l) => [l.startS, l.endS]));
    expect(d.laps[2]).toMatchObject({ name: "Récupération", lapType: "recovery" });
    expect(d.laps[1].metrics.distanceM).toBe(100);
  });

  it("la montre n'a qu'un tour : le découpage d'Agon s'affiche d'office, récups comprises", () => {
    const s = session({ recoverySpeed: 1.2, extraRest: false });
    const one: DetailLap = {
      startS: 0, endS: s.laps[s.laps.length - 1].endS, name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null,
      reps: null, loadKg: null, origin: "watch", status: "validated", needsReview: false,
    };
    const d = detailOf({ stream: s.stream, laps: [] }, [one]);
    const p = autoProposalLaps(d);
    expect(p).not.toBeNull();
    expect(p).toHaveLength(41);
    expect(p!.filter((l) => plan.find((b) => b.ref === l.plannedBlockRef)?.kind === "rest")).toHaveLength(19);
    // Chaque 100 m tombe sur son segment rapide (lissage ±5 s) ; le premier est
    // coupé de l'échauffement au prorata du temps prévu, donc moins précis.
    const efforts = p!.filter((l) => plan.find((b) => b.ref === l.plannedBlockRef)?.name === "Course 100 m");
    expect(efforts).toHaveLength(20);
    efforts.forEach((l, i) => expect(Math.abs(l.startS - (600 + i * 78))).toBeLessThanOrEqual(i === 0 ? 20 : 10));
  });

  it("proposition à la demande : alignée sur les segments, récups comprises", () => {
    const d = detailOf(session({ recoverySpeed: 1.2, extraRest: true }));
    expect(proposeDetailLaps(d)).toHaveLength(41);
  });
});

describe("type de tour d'après la montre", () => {
  it("étapes FIT / TCX → Échauffement, Effort, Récup, Retour au calme", () => {
    expect(["active", "interval", "rest", "Resting", "recovery", "warmup", "cooldown", "other", null].map(phaseFromIntensity))
      .toEqual(["work", "work", "recovery", "recovery", "recovery", "warmup", "cooldown", null, null]);
  });

  it("sortie libre (tous les tours « active ») : aucun type inventé", () => {
    const watch: WatchLap[] = [0, 1, 2].map((i) => ({ startS: i * 300, endS: (i + 1) * 300, trigger: "distance", intensity: "active", watch: null }));
    const laps: DetailLap[] = watch.map((w) => ({
      startS: w.startS, endS: w.endS, name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null,
      reps: null, loadKg: null, origin: "watch" as const, status: "validated" as const, needsReview: false,
    }));
    expect(withWatchPhases(laps, watch).map((l) => l.lapType ?? null)).toEqual([null, null, null]);
  });

  it("un type choisi à la main n'est jamais remplacé", () => {
    const watch: WatchLap[] = [{ startS: 0, endS: 60, trigger: null, intensity: "rest", watch: null }];
    const lap: DetailLap = {
      startS: 0, endS: 60, name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null,
      reps: null, loadKg: null, origin: "watch", status: "validated", needsReview: false, lapType: "work",
    };
    expect(withWatchPhases([lap], watch)[0].lapType).toBe("work");
  });
});
