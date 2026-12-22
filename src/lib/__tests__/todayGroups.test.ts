import { describe, expect, it } from "vitest";
import { groupTodayAthletes, type TodaySignals } from "../todayGroups";

const A = (athleteId: string, hasWellness = true) => ({ athleteId, athleteName: athleteId, hasWellness });
const none: TodaySignals = { injuries: [], alerts: [], missed: [], unfinished: [] };
const shape = (g: ReturnType<typeof groupTodayAthletes>) => g.map((x) => [x.key, x.rows.map((r) => r.athlete.athleteId)]);

describe("groupTodayAthletes", () => {
  it("garde tous les athlètes, même sans séance ni wellness", () => {
    expect(shape(groupTodayAthletes([A("a", false), A("b")], none))).toEqual([["noWellness", ["a"]], ["ok", ["b"]]]);
  });

  it("range du plus urgent au moins urgent, une seule fois chacun, avec tous les motifs", () => {
    const g = groupTodayAthletes([A("ok"), A("vide", false), A("manque"), A("cloture"), A("feu"), A("blesse")], {
      injuries: [{ athleteId: "blesse", day: "2026-12-22", note: "Genou" }],
      alerts: [
        { athleteId: "blesse", level: "alerte", light: "red", text: "x" },
        { athleteId: "feu", level: "vigilance", light: "orange", text: "y" },
      ],
      missed: [
        { athleteId: "manque", sessionName: "Force", date: "2026-12-21" },
        { athleteId: "feu", sessionName: "VMA", date: "2026-12-21" },
      ],
      unfinished: [{ id: "w1", athleteId: "cloture", sessionName: "Bas", scheduledDate: "2026-12-20", loggedSets: 3 }],
    });
    expect(shape(g)).toEqual([
      ["injury", ["blesse"]], ["alert", ["feu"]], ["todo", ["cloture", "manque"]], ["noWellness", ["vide"]], ["ok", ["ok"]],
    ]);
    expect(g[0].rows[0].reasons.map((r) => r.kind)).toEqual(["injury", "alert"]);
    expect(g[1].rows[0].reasons.map((r) => r.kind)).toEqual(["alert", "missed"]);
  });

  it("met les alertes rouges avant les orange", () => {
    const g = groupTodayAthletes([A("a"), A("z")], {
      ...none,
      alerts: [
        { athleteId: "a", level: "vigilance", light: "orange", text: "" },
        { athleteId: "z", level: "alerte", light: "red", text: "" },
      ],
    });
    expect(shape(g)).toEqual([["alert", ["z", "a"]]]);
  });
});
