// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import { WeeklyDialog } from "../WeeklyDialog";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "c" } }) }));

const row = (p: object = {}) => ({
  id: "s1", coach_id: "c", athlete_id: "a", active: true, created_at: "2027-01-01", title: "Point hebdo", first_day: "2027-01-09", local_time: "10:00:00",
  timezone: "Europe/Paris", duration_min: 45, interval_weeks: 1, lead_days: 7, video_mode: "telephone", video_url: null, note: null, paused_until: null, calendar_event_id: null, dates: [{ series_day: "2099-01-10" }], ...p,
});

function show(rows: object[]) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const rec = (fn: string, out: unknown) => (args: Record<string, unknown>) => { calls.push({ fn, args }); return out; };
  setDbForTests(fakeDb({ appointment_series: rows as Record<string, unknown>[] }, undefined, {
    calendar_status: () => [], calendar_sync_target: () => null,
    appointment_series_save: rec("save", "s1"), appointment_series_pause: rec("pause", 1), appointment_series_resume: rec("resume", null),
  }).db);
  const onClose = vi.fn();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><WeeklyDialog athleteId="a" athleteName="Léa" onClose={onClose} /></QueryClientProvider>);
  return { calls, onClose };
}

describe("WeeklyDialog", () => {
  afterEach(() => setDbForTests(null));

  it("nouveau point hebdo : rythme et délai envoyés", async () => {
    const { calls, onClose } = show([row({ athlete_id: "autre" })]);
    fireEvent.change(await screen.findByLabelText("Première date"), { target: { value: "2099-01-10" } });
    fireEvent.change(screen.getByLabelText("Heure"), { target: { value: "10:30" } });
    fireEvent.click(screen.getByText("Téléphone"));
    expect(screen.getByText(/La première proposition part le 3 janvier/)).toBeTruthy();
    fireEvent.click(screen.getByText("Programmer"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls[0].args).toMatchObject({ p_series: null, p_athlete: "a", p_first_day: "2099-01-10", p_time: "10:30", p_weeks: 1, p_lead_days: 7, p_video_mode: "telephone" });
  });

  it("pause avec date de reprise, après confirmation", async () => {
    const { calls } = show([row()]);
    fireEvent.click(await screen.findByText("Mettre en pause"));
    expect(calls).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Reprise le"), { target: { value: "2099-02-01" } });
    fireEvent.click(screen.getByText("Mettre en pause"));
    await waitFor(() => expect(calls[0]).toEqual({ fn: "pause", args: { p_series: "s1", p_resume: "2099-02-01" } }));
  });

  it("réglage : repart après la dernière date déjà proposée", async () => {
    show([row({ first_day: "2099-01-03" })]);
    expect((await screen.findByLabelText<HTMLInputElement>("Prochaine date à proposer")).value).toBe("2099-01-17");
    expect(screen.getByText(/Déjà proposé jusqu'au 10 janvier/)).toBeTruthy();
  });

  it("en pause : reprendre", async () => {
    const { calls } = show([row({ paused_until: "infinity" })]);
    expect(await screen.findByText("En pause jusqu'à nouvel ordre")).toBeTruthy();
    fireEvent.click(screen.getByText("Reprendre"));
    await waitFor(() => expect(calls[0].fn).toBe("resume"));
  });

  it("série de l'agenda : jour et heure verrouillés", async () => {
    show([row({ calendar_event_id: "maitre" })]);
    expect(await screen.findByText(/se changent dans Google Agenda/)).toBeTruthy();
    expect(screen.queryByLabelText("Heure")).toBeNull();
  });
});
