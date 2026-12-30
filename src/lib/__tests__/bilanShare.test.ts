import { describe, expect, it } from "vitest";
import { bilanPeriod, computeBilan, type BilanInput } from "@shared/domain/bilan";
import { runPlanContextFromRefs } from "@shared/domain/plannedRunKm";
import { defaultPeriod, shiftPeriod, snapshotForAthlete } from "../bilanShare";

describe("période proposée", () => {
  it("le dernier bloc de 28 jours terminé depuis le début du coaching", () => {
    // Blocs : 5 oct → 1 nov, 2 → 29 nov, 30 nov → 27 déc.
    expect(defaultPeriod("2026-10-05", "2026-12-29")).toEqual({ from: "2026-11-30", to: "2026-12-27" });
    expect(defaultPeriod("2026-10-05", "2026-12-27")).toEqual({ from: "2026-11-02", to: "2026-11-29" });
  });
  it("premier bloc en cours, début inconnu, début à venir", () => {
    expect(defaultPeriod("2026-12-20", "2026-12-29")).toEqual({ from: "2026-12-20", to: "2027-01-16" });
    for (const s of [null, "2027-01-04"]) expect(defaultPeriod(s, "2026-12-29")).toEqual({ from: "2026-12-01", to: "2026-12-28" });
  });
  it("décale de 4 semaines", () => {
    expect(shiftPeriod({ from: "2026-11-30", to: "2026-12-27" }, -1)).toEqual({ from: "2026-11-02", to: "2026-11-29" });
  });
});

describe("version de l'athlète", () => {
  const p = bilanPeriod("2026-11-30", "2026-12-27", null);
  if (p.ok === false) throw new Error(p.error);
  const row = (n: number, status: string, cancel_reason: string | null = null) => ({
    id: `w${n}`, session_id: "s", session_name: "Force", scheduled_date: `2026-12-0${n}`, status, cancel_reason, cancel_kind: cancel_reason ? "athlete" : null,
    rpe_score: null, duration_s: null, sets_total: 0, sets_done: 0, has_entries: false, prescribed: null, criterion_met: null, athlete_modifications: null,
  });
  const input = {
    period: p.period, today: "2026-12-29", coachingStart: null,
    workouts: [row(1, "planned"), row(2, "planned"), row(3, "planned"), row(4, "skipped", "motivation")],
    energy: [], program: [], occurrenceLogs: [], tests: [], competitions: [], excuses: {}, wellness: [], sleepTargetH: null, reviewsEnabled: false,
    reviews: [], coachReplies: [], habits: { enabled: false, list: [], logs: [] }, nutrition: null, records: [], testResults: [],
    runContext: runPlanContextFromRefs(null),
  } as unknown as BilanInput;

  it("sans raison d'annulation, ni saisie manquante, ni liste des séances ; les chiffres restent", () => {
    const b = computeBilan(input);
    expect(b.sessions.reasons).toEqual([{ reason: "motivation", n: 1 }]);
    expect(b.missing.length).toBeGreaterThan(0);
    const s = snapshotForAthlete(b);
    expect(JSON.stringify(s)).not.toContain("motivation");
    expect(s.bilan.missing).toEqual([]);
    expect(s.bilan.list).toEqual([]);
    expect(s.bilan.sessions.attendance).toEqual(b.sessions.attendance);
    expect(s.levers.map((l) => l.key)).toEqual(["assiduite"]);
    expect(b.sessions.reasons).toHaveLength(1);
  });
});
