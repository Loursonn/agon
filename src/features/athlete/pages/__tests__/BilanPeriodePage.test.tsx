import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { bilanPeriod, computeBilan, type BilanInput } from "@shared/domain/bilan";
import { runPlanContextFromRefs } from "@shared/domain/plannedRunKm";
import { wellnessEntries, wellnessRowsToHistory, type WellnessRow } from "@shared/domain/wellness";
import { snapshotForAthlete } from "@/lib/bilanShare";
import BilanPeriodePage from "../BilanPeriodePage";

const markSeen = vi.fn();
let shares: unknown[] = [];
let isError = false;
vi.mock("@/features/shared/context/AthleteContext", () => ({ useAthleteContext: () => ({ athleteId: "a" }) }));
vi.mock("@/features/athlete/components/AthletePageHeader", () => ({ AthletePageHeader: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock("@/features/shared/hooks/useBilan", () => ({
  useBilanShares: () => ({ data: isError ? undefined : shares, isLoading: false, isError }),
  useMarkBilanSeen: () => ({ mutate: markSeen }),
}));

// 3 + 3 + 4 + 4 + 4 = 18 sur 25 : 72 / 100.
const wellness = wellnessEntries(wellnessRowsToHistory(["2026-12-01", "2026-12-02", "2026-12-03"].map((day) => ({
  athlete_id: "a", day, fatigue: 3, sommeil: 3, stress: 4, energie: 4, doms: 4, bedtime: null, wake: null, sleep_hours: 7.5, sleep_interrupted: null,
  sleep_interrupt_note: null, doms_zones: [], doms_points: [], injury_note: null, weight_kg: null, archived: false,
}) as WellnessRow)));

const share = (id: string, from: string, to: string, seenAt: string | null, message: string | null) => {
  const p = bilanPeriod(from, to, null);
  if (p.ok === false) throw new Error(p.error);
  const bilan = computeBilan({
    period: p.period, today: "2026-12-29", coachingStart: null, workouts: [], energy: [], program: [], occurrenceLogs: [], tests: [], competitions: [],
    excuses: {}, wellness, sleepTargetH: null, reviewsEnabled: false, reviews: [], coachReplies: [], habits: { enabled: false, list: [], logs: [] },
    nutrition: null, records: [{ exercise_ref: "Squat", kg: 92.5, date: to }], testResults: [], runContext: runPlanContextFromRefs(null),
  } as BilanInput);
  return { ...snapshotForAthlete(bilan), id, from, to, message, sharedAt: "2026-12-29T09:00:00Z", seenAt };
};
const show = () => render(<MemoryRouter><BilanPeriodePage /></MemoryRouter>);

describe("Ton bilan (athlète)", () => {
  beforeEach(() => { markSeen.mockClear(); isError = false; });

  it("montre le mot et les chiffres figés, marque lu une fois, et passe à un bilan plus ancien déjà lu", () => {
    shares = [share("s2", "2026-11-30", "2026-12-27", null, "Bravo"), share("s1", "2026-11-02", "2026-11-29", "2026-12-01", "Ancien mot")];
    show();
    expect(screen.getByText("Bravo")).toBeTruthy();
    expect(screen.getByText("Squat")).toBeTruthy();
    expect(screen.getByText(/Chiffres figés le 29 déc/)).toBeTruthy();
    expect(screen.getByText("72 / 100")).toBeTruthy();
    expect(screen.getByText("7 h 30")).toBeTruthy();
    expect(screen.queryByText("Pour toi seulement")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "2 → 29 nov." }));
    expect(screen.getByText("Ancien mot")).toBeTruthy();
    expect(markSeen.mock.calls).toEqual([["s2"]]);
  });

  it("une panne ne dit pas « pas de bilan »", () => {
    isError = true;
    show();
    expect(screen.getByRole("alert").textContent).toContain("non chargé");
    expect(screen.queryByText(/pas encore partagé/)).toBeNull();
  });
});
