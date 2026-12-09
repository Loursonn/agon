/**
 * Tours sur la montre = tours de la séance prévue.
 *
 * Une séance envoyée sur Garmin produit un tour par étape jouée (répétitions
 * déroulées). Agon rapproche ensuite les tours remontés des blocs prévus
 * (`flattenPlannedSession` → `lapsForActivity`) au nombre près : le moindre
 * tour en trop ou en moins et plus rien n'est nommé.
 */
import { describe, expect, it } from "vitest";
import { translateEnergySession } from "../garminTraining/translate";
import type { AgonEnergySession, AthleteTrainingContext, GarminStep, GarminWorkoutStep } from "../garminTraining/types";
import { flattenPlannedSession, lapsForActivity, type PlanBlock, type PlanStep } from "../domain/hyroxLaps";
import type { WatchLap } from "../activityFiles/stream";

const ctx: AthleteTrainingContext = { hrZoneBounds: [130, 145, 160, 172], refs: { VMA: { value: 18, unit: "km/h" } } };

/** Ce que joue la montre : chaque étape exécutée ferme un tour. */
function playedSteps(steps: GarminStep[]): GarminWorkoutStep[] {
  const out: GarminWorkoutStep[] = [];
  for (const s of steps) {
    if (s.type === "WorkoutStep") {
      out.push(s);
      continue;
    }
    for (let i = 0; i < s.repeatValue; i++) {
      const body = playedSteps(s.steps);
      const last = body[body.length - 1];
      const skip = s.skipLastRestStep && i === s.repeatValue - 1 && last && (last.intensity === "REST" || last.intensity === "RECOVERY");
      out.push(...(skip ? body.slice(0, -1) : body));
    }
  }
  return out;
}

type Session = Partial<AgonEnergySession> & { intervals?: PlanStep[]; classique_structure?: { blocks: PlanBlock[] } | null };

function check(session: Session) {
  const s = { name: "Séance", session_kind: "vo2", modality: null, intervals: [], ...session } as unknown as AgonEnergySession;
  const r = translateEnergySession(s, ctx);
  if (!r.ok) throw new Error(r.reason);
  const played = playedSteps(r.workout.segments[0].steps);
  const blocks = flattenPlannedSession(session as Parameters<typeof flattenPlannedSession>[0]);
  const lapKind = (st: GarminWorkoutStep) => (st.intensity === "REST" || st.intensity === "RECOVERY" ? "rest" : "effort");
  const blockKind = (b: { kind: string }) => (b.kind === "rest" ? "rest" : "effort");
  // Tours à 60 s chacun, comme remontés par la montre.
  const watch: WatchLap[] = played.map((_, i) => ({ startS: i * 60, endS: (i + 1) * 60, trigger: null, intensity: null, watch: null }));
  return { played, blocks, laps: played.map(lapKind), planned: blocks.map(blockKind), match: lapsForActivity(watch, blocks) };
}

const iv = (id: string, role: string, duration: { kind: "time" | "distance" | "calories" | "lap_button"; value?: number }) =>
  ({ type: "interval", id, role, duration, target: { kind: "none" } }) as unknown as PlanStep;

describe("export Garmin : autant de tours, dans le même ordre, que la séance prévue", () => {
  it("échauffement + 10 × 400 m récup 200 m (récup entre) + retour au calme", () => {
    const r = check({
      intervals: [
        iv("wu", "warmup", { kind: "time", value: 900 }),
        {
          type: "group", id: "g", role: "work", repeat: 10,
          children: [iv("w", "work", { kind: "distance", value: 400 })],
          rest_between: iv("r", "recovery", { kind: "distance", value: 200 }),
        } as unknown as PlanStep,
        iv("cd", "cooldown", { kind: "time", value: 600 }),
      ],
    });
    expect(r.laps).toEqual(r.planned);
    expect(r.played).toHaveLength(1 + 10 + 9 + 1);
    expect(r.match.named).toBe(true);
    expect(r.match.laps.map((l) => l.plannedBlockRef).slice(0, 4)).toEqual(["wu", "g#1/w", "g#1/r", "g#2/w"]);
    expect(r.match.laps[19].plannedBlockRef).toBe("g#10/w");
  });

  it("récup dans le groupe (effort + récup) : la dernière récup est bien faite", () => {
    const r = check({
      intervals: [
        {
          type: "group", id: "g", role: "work", repeat: 6,
          children: [iv("w", "work", { kind: "time", value: 30 }), iv("r", "recovery", { kind: "time", value: 30 })],
        } as unknown as PlanStep,
      ],
    });
    expect(r.laps).toEqual(r.planned);
    expect(r.played).toHaveLength(12);
  });

  it("répétition × 2 avec récup entre : pas de récup après la 2ᵉ", () => {
    const r = check({
      intervals: [
        {
          type: "group", id: "g", role: "work", repeat: 2,
          children: [iv("w", "work", { kind: "distance", value: 2000 })],
          rest_between: iv("r", "rest", { kind: "time", value: 120 }),
        } as unknown as PlanStep,
      ],
    });
    expect(r.laps).toEqual(["effort", "rest", "effort"]);
    expect(r.laps).toEqual(r.planned);
  });

  it("groupe joué une fois avec récup entre : aucune récup", () => {
    const r = check({
      intervals: [
        {
          type: "group", id: "g", role: "work", repeat: 1,
          children: [iv("w", "work", { kind: "distance", value: 1000 })],
          rest_between: iv("r", "rest", { kind: "time", value: 120 }),
        } as unknown as PlanStep,
      ],
    });
    expect(r.laps).toEqual(r.planned);
    expect(r.played).toHaveLength(1);
  });

  it("groupes imbriqués : 3 × (6 × 30/30, récup entre) avec 3' entre les séries", () => {
    const r = check({
      intervals: [
        iv("wu", "warmup", { kind: "lap_button" }),
        {
          type: "group", id: "outer", role: "work", repeat: 3,
          children: [
            {
              type: "group", id: "inner", role: "work", repeat: 6,
              children: [iv("w", "work", { kind: "time", value: 30 })],
              rest_between: iv("r", "recovery", { kind: "time", value: 30 }),
            },
          ],
          rest_between: iv("big", "rest", { kind: "time", value: 180 }),
        } as unknown as PlanStep,
        iv("cd", "cooldown", { kind: "lap_button" }),
      ],
    });
    expect(r.laps).toEqual(r.planned);
    expect(r.played).toHaveLength(1 + 3 * (6 + 5) + 2 + 1);
    expect(r.match.named).toBe(true);
  });

  it("circuit à la distance, au temps et au bouton Tour (ateliers)", () => {
    const r = check({
      session_kind: "specifique",
      intervals: [
        {
          type: "group", id: "c", role: "work", repeat: 4,
          children: [
            iv("run", "work", { kind: "distance", value: 1000 }),
            { type: "exercise", id: "wb", role: "work", exercise_id: "wb", exercise_name: "Wall balls", reps_min: 20, target: { kind: "none" } },
            { type: "exercise", id: "pl", role: "work", exercise_id: "pl", exercise_name: "Planche", duration: { kind: "time", value: 45 }, target: { kind: "none" } },
            iv("btn", "work", { kind: "lap_button" }),
          ],
          rest_between: iv("r", "rest", { kind: "time", value: 90 }),
        } as unknown as PlanStep,
      ],
    });
    expect(r.laps).toEqual(r.planned);
    expect(r.played).toHaveLength(4 * 4 + 3);
    expect(r.match.named).toBe(true);
  });

  it("format classique : « 3 × 45 s » = 3 tours", () => {
    const r = check({
      session_kind: "specifique",
      format: "classique",
      classique_structure: {
        blocks: [
          { id: "b", title: "Gainage", items: [{ id: "p", name: "Planche", prescription: "3 × 45 s" }, { id: "s", name: "Side plank", prescription: "30 s" }] },
        ],
      },
    });
    expect(r.played).toHaveLength(4);
    expect(r.blocks).toHaveLength(4);
    expect(r.match.named).toBe(true);
    expect(r.match.laps.map((l) => l.plannedBlockRef)).toEqual(["b/p#1", "b/p#2", "b/p#3", "b/s"]);
  });
});

describe("rapprochement : tour de fin après la séance", () => {
  const blocks = flattenPlannedSession({
    intervals: [iv("wu", "warmup", { kind: "time", value: 600 }), iv("w", "work", { kind: "distance", value: 3000 }), iv("cd", "cooldown", { kind: "time", value: 300 })],
  });
  const lap = (a: number, b: number): WatchLap => ({ startS: a, endS: b, trigger: null, intensity: null, watch: null });

  it("séance terminée, la montre enregistre encore quelques secondes : tours nommés, le dernier reste libre", () => {
    const r = lapsForActivity([lap(0, 600), lap(600, 1300), lap(1300, 1600), lap(1600, 1640)], blocks);
    expect(r.named).toBe(true);
    expect(r.laps.map((l) => l.plannedBlockRef)).toEqual(["wu", "w", "cd", null]);
    expect(r.laps[3]).toMatchObject({ name: null, origin: "watch", status: "validated" });
  });

  it("tour en plus trop long : on ne devine pas", () => {
    const r = lapsForActivity([lap(0, 600), lap(600, 1300), lap(1300, 1600), lap(1600, 2400)], blocks);
    expect(r.named).toBe(false);
    expect(r.proposalAvailable).toBe(true);
  });
});
