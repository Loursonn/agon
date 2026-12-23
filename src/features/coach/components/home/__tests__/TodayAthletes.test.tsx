import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { groupTodayAthletes } from "@/lib/todayGroups";
import type { TodayAthlete } from "@/features/shared/hooks/useCoachDashboard";
import { TodayAthletes } from "../TodayAthletes";

vi.mock("@/features/coach/components/notifications/WellnessNudgeButton", () => ({
  WellnessNudgeButton: () => <span data-testid="wellness-nudge" />,
}));

const A = (athleteId: string, score: number | null, over: Partial<TodayAthlete> = {}): TodayAthlete => ({
  athleteId, athleteName: athleteId, sessions: [], hasWellness: score != null, wellnessScore: score,
  wellnessColor: "#fff", wellnessLabel: null, injuryNote: null, ...over,
});

describe("TodayAthletes", () => {
  it("montre chaque athlète dans son groupe, avec wellness, relance et motifs cliquables", () => {
    const onOpen = vi.fn();
    const groups = groupTodayAthletes([A("Léa", 82), A("Max", null), A("Zoé", 41)], {
      injuries: [],
      alerts: [{ athleteId: "Zoé", level: "alerte", light: "red", text: "Sommeil très bas" }],
      missed: [{ athleteId: "Zoé", sessionName: "Force", date: "2026-12-21" }],
      unfinished: [],
    });
    render(<TodayAthletes groups={groups} onOpen={onOpen} />);

    expect(screen.getAllByTestId("today-athlete")).toHaveLength(3);
    const alert = within(screen.getByRole("group", { name: "Alerte wellness" }));
    expect(alert.getByText("41")).toBeTruthy();
    expect(alert.getByText("Force — non réalisée hier")).toBeTruthy();
    fireEvent.click(alert.getByText("Sommeil très bas"));
    expect(onOpen).toHaveBeenCalledWith("/coach/athletes/Zoé/suivi?view=wellness");

    expect(within(screen.getByRole("group", { name: "Wellness non rempli" })).getByTestId("wellness-nudge")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Rien à signaler" })).queryByTestId("wellness-nudge")).toBeNull();
  });
});
