import { describe, expect, it } from "vitest";
import { SPRINT_100M_ID, defaultVcTests, planIssue, proposedPlan, shiftPlan, vcTests, type VcTestDef } from "../vcTestPlan";

const DEFS: VcTestDef[] = [
  { id: "cooper", name: "Demi-Cooper", cs_effort_s: 360 },
  { id: "t12", name: "Course 12 min", cs_effort_s: 720 },
  { id: "t3", name: "Course 3 min", cs_effort_s: 180 },
  { id: "t6", name: "Course 6 min", cs_effort_s: 360 },
  { id: "d3", name: "Course 3 000 m", cs_distance_m: 3000 },
  { id: "d1", name: "Course 1 000 m", cs_distance_m: 1000 },
  { id: "d2", name: "Course 2 000 m", cs_distance_m: 2000 },
  { id: SPRINT_100M_ID, name: "Sprint 100 m", category: "vitesse" },
  { id: "bench", name: "Développé couché", category: "force" },
];
const TODAY = "2026-12-22"; // mardi

describe("programmer un test VC", () => {
  it("temps ou distance : 3 efforts du plus court au plus long", () => {
    expect(defaultVcTests(DEFS, "temps").map((d) => d.id)).toEqual(["t3", "t6", "t12"]);
    expect(defaultVcTests(DEFS, "distance").map((d) => d.id)).toEqual(["d1", "d2", "d3"]);
    expect(vcTests(DEFS, "temps")).toHaveLength(4);
  });
  it("propose mardi, jeudi et samedi de la semaine qui vient", () => {
    expect(proposedPlan(DEFS, "vc", "temps", TODAY).map((r) => r.date)).toEqual(["2026-12-29", "2026-12-31", "2027-01-02"]);
  });
  it("depuis un jour du calendrier : ce jour, puis tous les deux jours", () => {
    expect(proposedPlan(DEFS, "vc", "distance", TODAY, "2026-12-23").map((r) => r.date)).toEqual(["2026-12-23", "2026-12-25", "2026-12-27"]);
  });
  it("semaine endurance : sprint le lundi, puis les trois efforts", () => {
    expect(proposedPlan(DEFS, "semaine", "temps", TODAY)).toEqual([
      { testId: SPRINT_100M_ID, date: "2026-12-28" },
      { testId: "t3", date: "2026-12-29" }, { testId: "t6", date: "2026-12-31" }, { testId: "t12", date: "2027-01-02" },
    ]);
    // Lundi déjà passé : on part du jour choisi, jamais d'une date passée.
    expect(proposedPlan(DEFS, "semaine", "temps", TODAY, "2026-12-23")[0].date).toBe("2026-12-23");
  });
  it("décaler le premier jour garde les écarts", () => {
    const rows = proposedPlan(DEFS, "vc", "temps", TODAY);
    expect(shiftPlan(rows, "2027-01-04").map((r) => r.date)).toEqual(["2027-01-04", "2027-01-06", "2027-01-08"]);
  });
  it("signale ce qui ne sera pas posé", () => {
    const rows = [
      { testId: "t3", date: "2026-12-29" }, { testId: "t3", date: "2026-12-29" },
      { testId: "t6", date: "2026-12-20" }, { testId: "t12", date: "2027-01-02" }, { testId: "d1", date: "" },
    ];
    const existing = [{ title: "course 12 min", date: "2027-01-02" }];
    expect(rows.map((r, i) => planIssue(r, i, rows, DEFS, existing, TODAY))).toEqual([null, "doublon", "passe", "deja-prevu", "passe"]);
  });
});
