// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useBookCoach } from "../useBookCoach";

const state = vi.hoisted(() => ({
  coachId: "coach" as string | null,
  viewOnly: false,
  athleteId: "lea",
  bookingUrl: "https://calendly.com/agon-demo/point" as string | null,
  slotsOpen: false,
}));
const asked = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "lea", email: "lea@example.com" }, profile: { coach_id: state.coachId, first_name: "Léa", last_name: "Démo" } }),
}));
vi.mock("@/features/shared/context/AthleteContext", () => ({
  useAthleteContext: () => ({ athleteId: state.athleteId, viewOnly: state.viewOnly }),
}));
vi.mock("@/features/shared/hooks/useCoachBooking", () => ({
  useCoachBooking: (id: string | null) => {
    asked(id);
    return { data: id ? { bookingUrl: state.bookingUrl, coachName: "Agon Démo" } : undefined };
  },
}));

vi.mock("@/features/shared/hooks/useAppointments", () => ({
  useBookingOpen: (id: string | null) => ({ data: id ? state.slotsOpen : undefined, isPending: !id }),
}));
vi.mock("@/features/athlete/components/appointments/BookSlotDialog", () => ({
  BookSlotDialog: ({ coachId, date }: { coachId: string; date?: string }) => <p>créneaux Agon {coachId} {date}</p>,
}));

function Page() {
  const { book, panel } = useBookCoach();
  return <>{book ? <button onClick={() => book("2027-01-06")}>réserver</button> : <p>rien</p>}{panel}</>;
}

describe("useBookCoach", () => {
  beforeEach(() => {
    Object.assign(state, { coachId: "coach", viewOnly: false, athleteId: "lea", bookingUrl: "https://calendly.com/agon-demo/point", slotsOpen: false });
    asked.mockClear();
    toast.success.mockClear();
  });

  it("ouvre le calendrier au jour choisi, puis se ferme quand Calendly confirme", () => {
    render(<Page />);
    expect(screen.queryByTitle("Réserver le point hebdo")).toBeNull();
    fireEvent.click(screen.getByText("réserver"));
    const params = new URL((screen.getByTitle("Réserver le point hebdo") as HTMLIFrameElement).src).searchParams;
    expect(params.get("date")).toBe("2027-01-06");
    expect(params.get("name")).toBe("Léa Démo");

    fireEvent(window, new MessageEvent("message", { origin: "https://calendly.com", data: { event: "calendly.event_scheduled" } }));
    expect(screen.queryByTitle("Réserver le point hebdo")).toBeNull();
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("créneaux ouverts dans Agon : ils passent avant Calendly", () => {
    state.slotsOpen = true;
    render(<Page />);
    fireEvent.click(screen.getByText("réserver"));
    expect(screen.getByText("créneaux Agon coach 2027-01-06")).toBeTruthy();
    expect(screen.queryByTitle("Réserver le point hebdo")).toBeNull();
  });

  it.each([
    ["coach sans lien", { bookingUrl: null }],
    ["athlète sans coach", { coachId: null }],
    ["athlète qui est son propre coach", { coachId: "lea" }],
    ["lecture seule", { viewOnly: true }],
    ["fiche d'un autre athlète", { athleteId: "autre" }],
  ])("rien à réserver : %s", (_nom, patch) => {
    Object.assign(state, patch);
    render(<Page />);
    expect(screen.getByText("rien")).toBeTruthy();
  });

  it("ne lit pas le lien du coach en lecture seule", () => {
    state.viewOnly = true;
    render(<Page />);
    expect(asked).toHaveBeenCalledWith(null);
  });
});
