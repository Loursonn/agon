import { describe, expect, it } from "vitest";
import { sessionCompletion, type CompletionEnergySession } from "../retoursCompletion";

const energy = (status: string, extra: Partial<CompletionEnergySession> = {}): CompletionEnergySession => ({
  status,
  completed: status === "completed",
  partial: false,
  watch_run: null,
  ...extra,
});

describe("sessionCompletion", () => {
  it("compte les séances énergie faites à la montre (cas signalé : 5/10 au lieu de 8/10)", () => {
    // Semaine type : 4 muscu (3 validées, 1 prévue aujourd'hui), 6 énergie
    // (2 validées, 3 faites montre au poignet sans validation, 1 prévue aujourd'hui).
    const workouts = [{ status: "completed" }, { status: "completed" }, { status: "completed" }, { status: "planned" }];
    const run = { plannedId: "x" };
    const energySessions = [
      energy("completed"),
      energy("completed"),
      energy("planned", { watch_run: run }),
      energy("planned", { watch_run: run }),
      energy("planned", { watch_run: run }),
      energy("planned"),
    ];
    expect(sessionCompletion(workouts, energySessions)).toEqual({ done: 8, total: 10 });
  });

  it("compte une muscu manquée liée à la main à une activité de montre", () => {
    expect(sessionCompletion([{ status: "missed", watch_run: { plannedId: "m" } }, { status: "missed" }], [])).toEqual({ done: 1, total: 2 });
  });

  it("compte une séance énergie faite en partie", () => {
    expect(sessionCompletion([], [energy("planned", { partial: true })])).toEqual({ done: 1, total: 1 });
  });

  it("ignore les séances passées (skipped), muscu comme énergie", () => {
    expect(sessionCompletion([{ status: "skipped" }, { status: "completed" }], [energy("skipped")])).toEqual({ done: 1, total: 1 });
  });

  it("ne compte pas une séance prévue sans validation ni montre", () => {
    expect(sessionCompletion([{ status: "planned" }, { status: "missed" }], [energy("planned"), energy("missed")])).toEqual({ done: 0, total: 4 });
  });
});
