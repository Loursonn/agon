// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Appointment } from "@/api/appointments";
import { appointmentWindow, closeAppointmentWindow } from "@/lib/appointmentWindow";
import { TodayAthletes } from "@/features/coach/components/home/TodayAthletes";
import type { TodayGroup } from "@/lib/todayGroups";
import type { TodayAthlete } from "@/features/shared/hooks/useCoachDashboard";

vi.mock("@/features/coach/components/notifications/WellnessNudgeButton", () => ({ WellnessNudgeButton: () => null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "c" } }) }));

const next: Appointment = {
  id: "r1", coach_id: "c", athlete_id: "a", series_id: null, title: "Point hebdo", starts_at: "2099-01-10T09:00:00Z", ends_at: "2099-01-10T09:45:00Z",
  status: "propose", video_mode: "lien", video_url: "https://visio.example/x", note: null, reply_note: null, coach_name: "Hugo", series_active: false,
};
const groups = [{ key: "ok", rows: [{ athlete: { athleteId: "a", athleteName: "Léa Démo", sessions: [], wellnessScore: 80, wellnessColor: "#00FF00", hasWellness: true }, reasons: [] }] }] as unknown as TodayGroup<TodayAthlete>[];

describe("prochain rendez-vous sur l'accueil", () => {
  afterEach(closeAppointmentWindow);

  it("état et liens, sans ouvrir la fiche de l'athlète", () => {
    const onOpen = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<TodayAthletes groups={groups} onOpen={onOpen} nextOf={() => next} />);
    expect(screen.getByText("En attente")).toBeTruthy();
    fireEvent.click(screen.getByText("Copier le lien"));
    expect(writeText).toHaveBeenCalledWith("https://visio.example/x");
    fireEvent.click(screen.getByText("Rejoindre"));
    fireEvent.click(screen.getByText(/Prochain rdv/));
    expect(appointmentWindow().openId).toBe("r1");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("aucun rendez-vous : raccourci pour en proposer un ; rien tant que la liste n'est pas lue", () => {
    const { rerender } = render(<TodayAthletes groups={groups} onOpen={vi.fn()} nextOf={() => null} />);
    expect(screen.getByText("Aucun rdv")).toBeTruthy();
    fireEvent.click(screen.getByText("Proposer"));
    expect(appointmentWindow().propose).toEqual({ athleteId: "a", athleteName: "Léa" });
    rerender(<TodayAthletes groups={groups} onOpen={vi.fn()} />);
    expect(screen.queryByText("Aucun rdv")).toBeNull();
  });
});
