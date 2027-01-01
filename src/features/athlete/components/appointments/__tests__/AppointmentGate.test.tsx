// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { appointmentVisibility } from "@/lib/appointmentWindow";
import { AppointmentGate } from "../AppointmentGate";

const api = vi.hoisted(() => ({
  list: [] as unknown[],
  accept: vi.fn(), decline: vi.fn(), pick: vi.fn(), slots: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/api/appointments", async (original) => ({
  ...await original<typeof import("@/api/appointments")>(),
  getAthleteAppointments: async () => api.list,
  acceptAppointment: api.accept, declineAppointment: api.decline, pickSlot: api.pick, getFreeSlots: api.slots,
}));

const rdv = (p: object = {}) => ({
  id: "r1", coach_id: "c", athlete_id: "a", series_id: null, title: "Point hebdo", starts_at: "2099-01-10T09:00:00Z", ends_at: "2099-01-10T09:45:00Z",
  status: "propose", video_mode: "lien", video_url: "https://visio.example/x", note: null, reply_note: null, coach_name: "Hugo", series_active: false, ...p,
});
const show = (path = "/athlete") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><AppointmentGate athleteId="a"><p>notifications</p></AppointmentGate></MemoryRouter>
  </QueryClientProvider>,
);

describe("AppointmentGate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Nouvelle ouverture de l'app : « Plus tard » oublié.
    appointmentVisibility(true, 0);
    appointmentVisibility(false, 60 * 60_000);
    api.list = [rdv()];
    api.slots.mockResolvedValue([{ starts_at: "2099-01-11T09:00:00Z", ends_at: "2099-01-11T09:45:00Z" }]);
  });

  it("proposition : une seule fenêtre, « Je serai là » répond", async () => {
    show();
    expect(await screen.findByText("Hugo te propose un appel")).toBeTruthy();
    expect(screen.queryByText("notifications")).toBeNull();
    fireEvent.click(screen.getByText("Je serai là"));
    await waitFor(() => expect(api.accept).toHaveBeenCalledWith("r1"));
  });

  it("« Plus tard » laisse la place à la fenêtre des notifications", async () => {
    show();
    fireEvent.click(await screen.findByText("Plus tard"));
    expect(await screen.findByText("notifications")).toBeTruthy();
    expect(api.accept).not.toHaveBeenCalled();
  });

  it("rendez-vous confirmé : rien ne s'ouvre seul, la notification l'ouvre", async () => {
    api.list = [rdv({ status: "confirme" })];
    const { unmount } = show();
    expect(await screen.findByText("notifications")).toBeTruthy();
    unmount();
    show("/athlete?rdv=r1");
    expect((await screen.findByText("Rejoindre la visio")).getAttribute("href")).toBe("https://visio.example/x");
  });

  it("créneau pris par un autre : message, et on reste sur la liste relue", async () => {
    api.pick.mockRejectedValue(new ApiError("x", { message: "x", code: "RDV01" }));
    show();
    fireEvent.click(await screen.findByText("Je ne peux pas"));
    fireEvent.click(await screen.findByRole("button", { name: /^\d+\sh/ }));
    fireEvent.click(screen.getByText(/^Réserver/));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ce créneau vient d'être pris, choisis-en un autre."));
    await waitFor(() => expect(api.slots.mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByText("Choisis un autre créneau")).toBeTruthy();
  });

  it("aucun créneau : un mot part au coach", async () => {
    api.slots.mockResolvedValue([]);
    show();
    fireEvent.click(await screen.findByText("Je ne peux pas"));
    fireEvent.click(await screen.findByText("Aucun créneau ne me va"));
    fireEvent.change(screen.getByLabelText(/Un mot/), { target: { value: "après 18 h" } });
    fireEvent.click(screen.getByText("Prévenir mon coach"));
    await waitFor(() => expect(api.decline).toHaveBeenCalledWith("r1", "après 18 h"));
  });
});
