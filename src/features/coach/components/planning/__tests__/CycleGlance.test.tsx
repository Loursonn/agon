import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CycleGlance } from "@/features/coach/components/planning/CycleGlance";

const shiftCycles = vi.fn(async (_: unknown) => undefined);
vi.mock("@/api/cycles", async (orig) => ({ ...(await orig<typeof import("@/api/cycles")>()), shiftCycles: (p: unknown) => shiftCycles(p), invalidateCycles: async () => undefined }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/features/coach/components/planning/drawers/PeriodDrawer", () => ({ PeriodDrawer: ({ state }: { state: { type: string; id: string } }) => <div>tiroir {state.type} {state.id}</div> }));
const tree = {
  macrocycles: [{ id: "ma", name: "Prépa", start_date: "2027-01-04", end_date: "2027-01-31" }],
  mesocycles: [{ id: "m1", macrocycle_id: "ma", name: "Méso", start_date: "2027-01-04", end_date: "2027-01-31" }],
  cycles: [
    { id: "a", mesocycle_id: "m1", name: "Base", start_date: "2027-01-04", end_date: "2027-01-17" },
    { id: "b", mesocycle_id: "m1", name: "Spé", start_date: "2027-01-18", end_date: "2027-01-31" },
  ],
  microcycles: [{ id: "b2", cycle_id: "b", week_number: 2, start_date: "2027-01-25", end_date: "2027-01-31", is_deload: true }],
  tests: [{ id: "t", title: "Test VC", date: "2027-01-20", type: "vc", completed: false }],
  competitions: [],
};
let timeline: Record<string, unknown> = {};
vi.mock("@/features/coach/components/planning/hooks/useTimelineData", () => ({ useTimelineData: () => timeline }));
vi.mock("@/features/shared/hooks/useLoadWeeks", () => ({
  usePlannedLoadWeeks: () => ({ data: { weeks: [{ from: "2027-01-04", sessions: [{ id: "s", day: "2027-01-06", label: "Seuil 5 × 6 min", focus: "endurance", planned: 80, done: null, plannedMinutes: [30, 25, 0] }] }] } }),
}));
vi.mock("@/features/shared/hooks/usePlannedRunKm", () => ({ usePlannedRunKm: () => ({ between: () => ({ km: null, estimatedKm: 0, sessions: 0, missing: 0 }) }) }));

const show = () => render(<QueryClientProvider client={new QueryClient()}><CycleGlance athleteId="ath" /></QueryClientProvider>);

describe("CycleGlance", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-29T10:00:00") });
    timeline = { data: tree, isError: false, refetch: vi.fn() };
    shiftCycles.mockClear();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("une colonne par semaine, type de semaine, jalons", () => {
    show();
    expect(screen.getAllByRole("button", { name: /^Semaine du/ }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Semaine du 4/01 : Mise en route", "Semaine du 11/01 : Charge", "Semaine du 18/01 : Tests", "Semaine du 25/01 : Décharge",
    ]);
    expect(screen.getByText("Test VC")).toBeTruthy();
    expect(screen.getByText("Seuil 5 × 6 min")).toBeTruthy();
  });

  it("clic sur une semaine : séances, puis ouverture de la semaine", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /Semaine du 4\/01/ }));
    expect(screen.getByText("80 pts")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Semaine du 25\/01/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir la semaine" }));
    expect(screen.getByText("tiroir microcycle b2")).toBeTruthy();
  });

  it("décaler un bloc : aperçu avant d'écrire, les suivants suivent", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Base" }));
    fireEvent.click(screen.getByRole("button", { name: "1 sem. plus tard" }));
    expect(screen.getByText(/Le bloc suivant se décale aussi/)).toBeTruthy();
    expect(shiftCycles).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Décaler" }));
    await waitFor(() => expect(shiftCycles).toHaveBeenCalledTimes(1));
    expect(shiftCycles.mock.calls[0][0]).toMatchObject({ cycles: [{ id: "b", start: "2027-01-25" }, { id: "a", start: "2027-01-11" }] });
  });

  it("lecture en échec : message et « Réessayer », pas une frise vide", () => {
    timeline = { data: undefined, isError: true, refetch: vi.fn() };
    show();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: /^Semaine du/ })).toHaveLength(0);
  });
});
