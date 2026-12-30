// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DayRow } from "../DayRow";
import type { WeekDay } from "@/features/shared/hooks/useActivePlan";

vi.mock("@/features/shared/components/fiches/DayFiches", () => ({ DayFiches: () => null }));

const day: WeekDay = {
  date: "2026-12-03", dow: 2, sessions: [], tests: [], competitions: [],
  lifeEvents: [{ id: "e1", title: "Kiné", kind: "soin", unavailable: false }],
};

function setup(viewOnly = false, { bookable = false, today = "2026-12-01" } = {}) {
  const onAddActivity = vi.fn();
  const onAddEvent = vi.fn();
  const onBookCoach = vi.fn();
  render(
    <DayRow
      day={day} today={today} onSessionPress={vi.fn()} onReschedule={vi.fn()} onTestPress={vi.fn()}
      freeActivities={[]} onAddActivity={onAddActivity} onEditActivity={vi.fn()} onAddCompetition={null}
      onAddEvent={onAddEvent} onBookCoach={bookable ? onBookCoach : null} viewOnly={viewOnly}
    />,
  );
  return { onAddActivity, onAddEvent, onBookCoach };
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

  it("propose « Rendez-vous avec le coach » au jour cliqué quand le coach a un lien", () => {
    const { onBookCoach } = setup(false, { bookable: true });
    fireEvent.click(screen.getByRole("button", { name: /^Ajouter le .*rendez-vous avec le coach/ }));
    fireEvent.click(screen.getByRole("button", { name: "Rendez-vous avec le coach" }));
    expect(onBookCoach).toHaveBeenCalledWith("2026-12-03");
    expect(screen.queryByRole("button", { name: "Rendez-vous avec le coach" })).toBeNull();
  });

  it("pas de rendez-vous sans lien du coach, ni sur un jour passé", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /^Ajouter le/ }));
    expect(screen.queryByText("Rendez-vous avec le coach")).toBeNull();
    cleanup();
    setup(false, { bookable: true, today: "2026-12-04" });
    fireEvent.click(screen.getByRole("button", { name: /^Ajouter le/ }));
    expect(screen.getByText("Entraînement libre")).toBeTruthy();
    expect(screen.queryByText("Rendez-vous avec le coach")).toBeNull();
  });

  it("lecture seule : pas de « + »", () => {
    setup(true, { bookable: true });
    expect(screen.queryByRole("button", { name: /^Ajouter le/ })).toBeNull();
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
