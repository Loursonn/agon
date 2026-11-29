// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DayRow } from "../DayRow";
import type { WeekDay } from "@/features/shared/hooks/useActivePlan";

vi.mock("@/features/shared/components/fiches/DayFiches", () => ({ DayFiches: () => null }));

const day: WeekDay = {
  date: "2026-12-03", dow: 2, sessions: [], tests: [], competitions: [],
  lifeEvents: [{ id: "e1", title: "Kiné", kind: "soin", unavailable: false }],
};

function setup(viewOnly = false) {
  const onAddActivity = vi.fn();
  const onAddEvent = vi.fn();
  render(
    <DayRow
      day={day} today="2026-12-01" onSessionPress={vi.fn()} onReschedule={vi.fn()} onTestPress={vi.fn()}
      freeActivities={[]} onAddActivity={onAddActivity} onEditActivity={vi.fn()} onAddCompetition={null}
      onAddEvent={onAddEvent} viewOnly={viewOnly}
    />,
  );
  return { onAddActivity, onAddEvent };
}

describe("DayRow · « + » du jour", () => {
  it("propose « Entraînement libre » et « Événement » (plus « Activité libre »)", () => {
    const { onAddActivity, onAddEvent } = setup();
    fireEvent.click(screen.getByRole("button", { name: /entraînement libre, événement ou compétition/ }));
    expect(screen.queryByText("Activité libre")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Événement/ }));
    expect(onAddEvent).toHaveBeenCalledWith("2026-12-03");
    fireEvent.click(screen.getByRole("button", { name: /entraînement libre, événement ou compétition/ }));
    fireEvent.click(screen.getByRole("button", { name: /Entraînement libre/ }));
    expect(onAddActivity).toHaveBeenCalledWith("2026-12-03");
  });

  it("un soin s'affiche avec son type, jamais comme une séance faite", () => {
    setup(true);
    expect(screen.getByText("Kiné")).toBeTruthy();
    expect(screen.getByText("Soin")).toBeTruthy();
    expect(screen.queryByText("Indisponible")).toBeNull();
    // Jour sans séance : toujours « Repos » (l'événement n'est pas un entraînement).
    expect(screen.getByText("Repos")).toBeTruthy();
  });
});
