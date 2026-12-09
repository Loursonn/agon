import { describe, expect, it } from "vitest";
import { assignPlannedBlock, flattenPlannedSession, plannedOptionLabel, type AssignableLap, type PlanStep } from "../domain/hyroxLaps";

/** 4 × 400 m, récup 1' entre les répétitions (3 récups). */
const intervals: PlanStep[] = [{
  type: "group", id: "g", role: "work", repeat: 4,
  children: [{ type: "interval", id: "r", role: "work", duration: { kind: "distance", value: 400 } }],
  rest_between: { type: "interval", id: "rec", role: "recovery", duration: { kind: "time", value: 60 } },
}];
const blocks = flattenPlannedSession({ intervals });
const runs = blocks.filter((b) => b.kind === "run");
const rests = blocks.filter((b) => b.kind === "rest");

const lap = (over: Partial<AssignableLap> = {}): AssignableLap & { comment: string | null } => ({
  name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null, reps: null, loadKg: null,
  status: "proposed", needsReview: true, comment: null, ...over,
});

describe("assignPlannedBlock", () => {
  it("rattache le tour et recale la suite sans les repos quand l'athlète ne « lape » pas les récups", () => {
    // Montre : un tour en trop au début (départ raté), puis les 4 × 400 m.
    const laps = [lap(), lap(), lap(), lap(), lap()];
    const out = assignPlannedBlock(laps, 1, runs[0].ref, blocks);
    expect(out[0]).toEqual(laps[0]);
    expect(out.slice(1).map((l) => l.plannedBlockRef)).toEqual(runs.map((b) => b.ref));
    expect(out[1]).toMatchObject({ name: "Course 400 m", status: "validated", needsReview: false });
  });

  it("compte les repos quand les tours suivants les contiennent", () => {
    // 7 tours = 4 efforts + 3 récups ; le premier tour était mal rattaché.
    const laps = Array.from({ length: 7 }, () => lap());
    const out = assignPlannedBlock(laps, 0, blocks[0].ref, blocks);
    expect(out.map((l) => l.plannedBlockRef)).toEqual(blocks.map((b) => b.ref));
  });

  it("un repos choisi recale la suite avec les repos", () => {
    const laps = [lap(), lap(), lap()];
    const out = assignPlannedBlock(laps, 0, rests[0].ref, blocks);
    expect(out.map((l) => l.plannedBlockRef)).toEqual([rests[0].ref, runs[1].ref, rests[1].ref]);
  });

  it("les tours au-delà du dernier tour prévu restent sans tour prévu", () => {
    const laps = [lap(), lap(), lap({ name: "Vieux nom", plannedBlockRef: "x" })];
    const out = assignPlannedBlock(laps, 0, runs[3].ref, blocks);
    expect(out.map((l) => l.plannedBlockRef)).toEqual([runs[3].ref, null, null]);
    expect(out[2].name).toBeNull();
  });

  it("« aucun » ne touche que ce tour et garde le commentaire", () => {
    const laps = [lap({ plannedBlockRef: runs[0].ref, name: "Course 400 m", comment: "dur" }), lap({ plannedBlockRef: runs[1].ref })];
    const out = assignPlannedBlock(laps, 0, null, blocks);
    expect(out[0]).toMatchObject({ plannedBlockRef: null, name: null, comment: "dur", status: "validated" });
    expect(out[1]).toEqual(laps[1]);
  });

  it("station : reprend distance, reps et charge prévues", () => {
    const wod: PlanStep[] = [
      { type: "interval", id: "run", role: "work", duration: { kind: "distance", value: 1000 } },
      { type: "exercise", id: "sled", role: "work", exercise_id: "ex-sled", exercise_name: "Sled push", duration: { kind: "distance", value: 50 }, weight_kg: 152 },
    ];
    const b = flattenPlannedSession({ intervals: wod });
    const out = assignPlannedBlock([lap({ reps: 12 })], 0, "sled", b);
    expect(out[0]).toMatchObject({ name: "Sled push 50 m", exerciseId: "ex-sled", distanceOverrideM: 50, loadKg: 152, reps: null });
  });

  it("index hors liste : rien ne change", () => {
    const laps = [lap()];
    expect(assignPlannedBlock(laps, 3, runs[0].ref, blocks)).toEqual(laps);
  });
});

describe("plannedOptionLabel", () => {
  it("numérote et précise la durée d'une récup", () => {
    expect(plannedOptionLabel(blocks, blocks[0])).toBe("1 · Course 400 m");
    expect(plannedOptionLabel(blocks, blocks[1])).toBe("2 · Récupération 1'");
    const run = { ...blocks[0], name: "Course", distanceM: 1000 };
    expect(plannedOptionLabel([run], run)).toBe("1 · Course 1 km");
  });
});
