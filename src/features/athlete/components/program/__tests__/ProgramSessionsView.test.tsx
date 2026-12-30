// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProgramSessionsView } from "../ProgramSessionsView";

const plan = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const desktop = vi.hoisted(() => ({ value: true }));
const refetch = vi.hoisted(() => vi.fn());

vi.mock("@/features/shared/hooks/useActivePlan", () => ({ useActivePlan: () => ({ refetch, ...plan.value }) }));
vi.mock("@/hooks/useIsDesktop", () => ({ useIsDesktop: () => desktop.value }));
vi.mock("@/features/shared/context/AthleteContext", () => ({
  useAthleteContext: () => ({ athleteId: "a1", viewOnly: true, freeSessions: [], setFreeSessions: vi.fn(), athleteProfile: null }),
}));
vi.mock("@/features/shared/hooks/useCoCoach", () => ({ useAthleteCoaches: () => ({ data: null }) }));
vi.mock("@/features/shared/hooks/useDayThemes", () => ({ useDayThemesRange: () => ({ data: [] }) }));
vi.mock("@/features/shared/hooks/usePlannedVsDone", () => ({ usePlannedVsDone: () => ({ data: [] }) }));
vi.mock("@/features/shared/hooks/useRescheduleWorkout", () => ({ useRescheduleWorkout: () => ({ isPending: false }) }));
vi.mock("@/features/shared/hooks/useSessionChains", () => ({
  useSessionChainsRange: () => ({ data: [] }), useFollowChainMove: () => ({}),
}));
vi.mock("@/features/shared/hooks/fiches/useDocSchedule", () => ({
  useDocSchedule: () => ({ data: [] }), groupScheduleByDate: () => new Map(),
}));
vi.mock("@/features/athlete/hooks/useBookCoach", () => ({ useBookCoach: () => ({ book: null, panel: null }) }));
vi.mock("../ProgramHeader", () => ({ ProgramHeader: () => null }));
vi.mock("../DayRow", () => ({ DayRow: ({ day, vertical }: { day: { date: string }; vertical: boolean }) => <div data-testid="day" data-vertical={String(vertical)}>{day.date}</div> }));
vi.mock("@/features/athlete/components/TestEntryPage", () => ({ TestEntryPage: () => null }));
vi.mock("@/features/athlete/components/FreeActivityModal", () => ({ FreeActivityModal: () => null }));

const week = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-12-${21 + i}`, dow: i, sessions: [], tests: [], competitions: [], lifeEvents: [],
}));
const show = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><ProgramSessionsView /></MemoryRouter>
  </QueryClientProvider>,
);

describe("ProgramSessionsView", () => {
  beforeEach(() => { refetch.mockClear(); desktop.value = true; });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("lecture en échec : le dit et propose de réessayer, jamais « Aucune séance »", () => {
    plan.value = { data: undefined, isError: true, isLoading: false, isFetching: false, fetchStatus: "idle" };
    show();
    expect(screen.getByRole("alert").textContent).toContain("n'ont pas pu être chargées");
    expect(screen.queryByText("Aucune séance cette semaine")).toBeNull();
    expect(screen.queryByText("Aucun cycle en cours")).toBeNull();
    // On peut toujours changer de semaine.
    expect(screen.getByRole("button", { name: "Semaine précédente" })).toBeTruthy();
    fireEvent.click(screen.getByText("Réessayer"));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("sans réseau et sans copie en mémoire : même message", () => {
    plan.value = { data: undefined, isError: false, isLoading: false, isFetching: false, fetchStatus: "paused" };
    show();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("sans réseau, autre semaine : jamais les séances de la semaine d'avant sous le mauvais titre", () => {
    plan.value = { data: { cycle: null, pastCycles: [], weekDays: week }, isPlaceholderData: true, isError: false, isLoading: false, isFetching: false, fetchStatus: "paused" };
    show();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryAllByTestId("day")).toHaveLength(0);
    expect(screen.queryByText(/21 déc/)).toBeNull();
  });

  it("relecture en échec avec une copie en mémoire : la semaine reste affichée", () => {
    plan.value = { data: { cycle: null, pastCycles: [], weekDays: week }, isError: true, isLoading: false, isFetching: false, fetchStatus: "idle" };
    show();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByTestId("day")).toHaveLength(7);
  });

  it("copie hors ligne d'une ancienne version (séances sans `state`) : la semaine s'affiche", () => {
    const old = (id: string, kind: string, status: string) => ({ id, kind, status, sessionName: id, scheduledDate: "2026-12-21", sessionId: id });
    const days = week.map((d, i) => (i === 0
      ? { ...d, sessions: [old("s1", "workout", "completed"), old("s2", "energy", "planned")] } : d));
    plan.value = { data: { cycle: null, pastCycles: [], weekDays: days }, isError: false, isLoading: false, isFetching: false, fetchStatus: "idle" };
    show();
    expect(screen.getAllByTestId("day")).toHaveLength(7);
  });

  it.each([[1184, "true"], [812, "false"]])("ordinateur, %i px de place : colonnes = %s", (width, vertical) => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width } as DOMRect);
    plan.value = { data: { cycle: null, pastCycles: [], weekDays: week }, isError: false, isLoading: false, isFetching: false, fetchStatus: "idle" };
    show();
    expect(screen.getAllByTestId("day")[0].dataset.vertical).toBe(vertical);
  });
});
