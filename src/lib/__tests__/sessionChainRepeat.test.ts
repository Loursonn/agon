import { describe, it, expect } from "vitest";
import { repeatChainWeekly } from "../sessionChainRepeat";

const items = [
  { kind: "workout" as const, sessionId: "plio", warmup: true },
  { kind: "energy" as const, assignmentId: "e1", restBeforeMin: 5 },
];
const energySessionOf = new Map([["e1", "s-400"]]);

describe("repeatChainWeekly", () => {
  it("reprend chaque semaine jusqu'à la fin du cycle, avec l'assignation de la même séance", () => {
    const out = repeatChainWeekly({
      day: "2026-12-18", until: "2027-01-08", items, energySessionOf,
      futureEnergy: [
        { id: "e2", day: "2026-12-25", energySessionId: "s-400" },
        { id: "e3", day: "2027-01-01", energySessionId: "autre" },
        { id: "e4", day: "2027-01-08", energySessionId: "s-400" },
        { id: "e5", day: "2027-01-15", energySessionId: "s-400" },
      ],
    });
    expect(out.map((o) => o.day)).toEqual(["2026-12-25", "2027-01-08"]);
    expect(out[0].items).toEqual([
      { kind: "workout", sessionId: "plio", warmup: true },
      { kind: "energy", assignmentId: "e2", restBeforeMin: 5, warmup: false },
    ]);
  });

  it("deux séances muscu : toujours reprises", () => {
    const out = repeatChainWeekly({
      day: "2026-12-18", until: "2026-12-31", energySessionOf: new Map(), futureEnergy: [],
      items: [{ kind: "workout", sessionId: "a" }, { kind: "workout", sessionId: "b" }],
    });
    expect(out.map((o) => o.day)).toEqual(["2026-12-25"]);
  });

  it("rien après la fin du cycle", () => {
    expect(repeatChainWeekly({ day: "2026-12-18", until: "2026-12-20", items, energySessionOf, futureEnergy: [] })).toEqual([]);
  });
});
