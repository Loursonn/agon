import { describe, expect, it } from "vitest";
import {
  SPRINT_100M_ID, bankTestFor, effortLabel, effortTestName, effortsTooClose, otherWeekTests, parseEffort,
  planIssue, proposedPlan, rowEffort, shiftPlan, type VcPlanRow, type VcTestDef,
} from "../vcTestPlan";

const DEFS: VcTestDef[] = [
  { id: "cooper", name: "Demi-Cooper", category: "endurance", cs_effort_s: 360 },
  { id: "t12", name: "Course 12 min", category: "endurance", cs_effort_s: 720 },
  { id: "t3", name: "Course 3 min", category: "endurance", cs_effort_s: 180 },
  { id: "t6", name: "Course 6 min", category: "endurance", cs_effort_s: 360 },
  { id: "d1", name: "Course 1 000 m", category: "endurance", cs_distance_m: 1000 },
  { id: "hyrox", name: "Course 1200 m", category: "endurance" },
  { id: SPRINT_100M_ID, name: "Sprint 100 m", category: "vitesse" },
  { id: "bench", name: "Développé couché", category: "force" },
];
const TODAY = "2026-12-22"; // mardi
const t = (text: string, date = "2026-12-29"): VcPlanRow => ({ type: "temps", text, date });
const d = (text: string, date = "2026-12-29"): VcPlanRow => ({ type: "distance", text, date });

describe("effort libre", () => {
  it("lit des minutes ou des mètres, refuse le vide et le hors bornes", () => {
    expect(["6", "7,5", "7:30", " 12 ", "60"].map((x) => parseEffort("temps", x))).toEqual([360, 450, 450, 720, 3600]);
    expect(["", "0", "0:59", "61", "7:75", "abc", "-6"].map((x) => parseEffort("temps", x))).toEqual(Array(7).fill(null));
    expect(["1200", "1 200", "400", "10000"].map((x) => parseEffort("distance", x))).toEqual([1200, 1200, 400, 10000]);
    expect(["", "399", "10001", "1,2", "1200 m"].map((x) => parseEffort("distance", x))).toEqual(Array(5).fill(null));
  });
  it("s'écrit comme les tests de la banque commune", () => {
    expect(effortLabel({ kind: "distance", value: 1200 })).toBe("1 200 m");
    expect(effortLabel({ kind: "distance", value: 800 })).toBe("800 m");
    expect(effortLabel({ kind: "temps", value: 420 })).toBe("7 min");
    expect(effortLabel({ kind: "temps", value: 425 })).toBe("7 min 05");
  });
  it("reprend le test de la banque, sinon un nouveau nom", () => {
    expect(bankTestFor(DEFS, { kind: "temps", value: 360 })?.id).toBe("t6"); // pas le Demi-Cooper
    expect(bankTestFor(DEFS, { kind: "distance", value: 360 })).toBeNull();
    // « Course 1200 m » (HYROX) n'est pas un effort de VC : jamais repris.
    expect(effortTestName(DEFS, { kind: "distance", value: 1200 })).toBe("Course 1 200 m");
  });
  it("prévient si les efforts sont trop proches, sauf quand on ne peut pas savoir", () => {
    expect(effortsTooClose([t("6"), t("7"), t("7:30")])).toBe(true);
    expect(effortsTooClose([t("6"), t("7"), t("8")])).toBe(false);
    expect(effortsTooClose([d("1000"), d("1200")])).toBe(true);
    expect(effortsTooClose([d("1200"), t("6"), t("6:30")])).toBe(false);
    expect(effortsTooClose([t("6"), t("")])).toBe(false);
  });
});

describe("programmer un test VC", () => {
  it("propose 3, 6, 12 min mardi, jeudi et samedi de la semaine qui vient", () => {
    expect(proposedPlan(DEFS, "vc", "temps", TODAY)).toEqual([t("3", "2026-12-29"), t("6", "2026-12-31"), t("12", "2027-01-02")]);
  });
  it("depuis un jour du calendrier : ce jour, puis tous les deux jours", () => {
    expect(proposedPlan(DEFS, "vc", "distance", TODAY, "2026-12-23")).toEqual([d("1000", "2026-12-23"), d("2000", "2026-12-25"), d("3000", "2026-12-27")]);
  });
  it("semaine endurance : sprint le lundi, puis les trois efforts", () => {
    expect(proposedPlan(DEFS, "semaine", "temps", TODAY)).toEqual([
      { type: "banque", testId: SPRINT_100M_ID, date: "2026-12-28" }, t("3", "2026-12-29"), t("6", "2026-12-31"), t("12", "2027-01-02"),
    ]);
    // Lundi déjà passé : on part du jour choisi, jamais d'une date passée.
    expect(proposedPlan(DEFS, "semaine", "temps", TODAY, "2026-12-23")[0].date).toBe("2026-12-23");
  });
  it("semaine endurance : les autres tests ne répètent pas les efforts libres", () => {
    expect(otherWeekTests(DEFS).map((x) => x.id)).toEqual(["cooper", "hyrox", SPRINT_100M_ID]);
  });
  it("décaler le premier jour garde les écarts", () => {
    const rows = proposedPlan(DEFS, "vc", "temps", TODAY);
    expect(shiftPlan(rows, "2027-01-04").map((r) => r.date)).toEqual(["2027-01-04", "2027-01-06", "2027-01-08"]);
  });
  it("signale ce qui ne sera pas posé", () => {
    const rows = [t("3"), t("3:00"), t("6", "2026-12-20"), t("12", "2027-01-02"), d("1200", ""), d("")];
    const existing = [{ title: "course 12 min", date: "2027-01-02" }];
    expect(rows.map((r, i) => planIssue(r, i, rows, DEFS, existing, TODAY))).toEqual([null, "doublon", "passe", "deja-prevu", "passe", "valeur"]);
    expect(rowEffort({ type: "banque", testId: "bench", date: "" })).toBeNull();
  });
});
