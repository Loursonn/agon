import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const mutation = { mutate: vi.fn(), isPending: false };
const defs = [
  { id: "t3", name: "Course 3 min", category: "endurance", cs_effort_s: 180 },
  { id: "t6", name: "Course 6 min", category: "endurance", cs_effort_s: 360 },
  { id: "t12", name: "Course 12 min", category: "endurance", cs_effort_s: 720 },
  { id: "d1", name: "Course 1 000 m", category: "endurance", cs_distance_m: 1000 },
  { id: "d2", name: "Course 2 000 m", category: "endurance", cs_distance_m: 2000 },
  { id: "d3", name: "Course 3 000 m", category: "endurance", cs_distance_m: 3000 },
];
const sessions = [{ id: "s", title: "Course 6 min", date: "2026-12-31", completed: false }];
vi.mock("@/features/shared/hooks/hyrox/useHyroxTests", () => ({ useScheduleVcPlan: () => mutation }));
vi.mock("@/features/shared/hooks/tests/useTestDefinitions", () => ({ useTestDefinitions: () => ({ data: defs, isLoading: false }) }));
vi.mock("@/features/shared/hooks/tests/useAthleteTests", () => ({ useAthleteTestSessions: () => ({ data: sessions }) }));
vi.mock("@shared/domain/dates", async (o) => ({ ...(await o<typeof import("@shared/domain/dates")>()), localIsoDay: () => "2026-12-22" }));

import { VcTestDrawer } from "../VcTestDrawer";

const open = () => render(<VcTestDrawer open mode="vc" athleteId="a" coachId="c" onClose={() => {}} />);
beforeEach(() => mutation.mutate.mockReset());

const effort = (kind: "temps" | "distance", value: number) => ({ kind, value });

describe("Programmer un test VC", () => {
  it("pose les efforts proposés, sauf celui déjà au calendrier ce jour-là", () => {
    open();
    expect(screen.getByText(/Déjà dans le calendrier/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Programmer 2 tests" }));
    expect(mutation.mutate).toHaveBeenCalledWith(
      [{ effort: effort("temps", 180), date: "2026-12-29" }, { effort: effort("temps", 720), date: "2027-01-02" }], expect.anything(),
    );
  });
  it("mélange distance et temps : 1 200 m + 6 min + 12 min", () => {
    open();
    fireEvent.change(screen.getByLabelText("Unité de l'effort 1"), { target: { value: "distance" } });
    expect(screen.getByRole("button", { name: /Programmer/ })).toBeDisabled(); // valeur vide
    fireEvent.change(screen.getByLabelText("Effort 1"), { target: { value: "1 200" } });
    fireEvent.change(screen.getByLabelText("Date du test 2"), { target: { value: "2026-12-30" } });
    fireEvent.click(screen.getByRole("button", { name: "Programmer 3 tests" }));
    expect(mutation.mutate.mock.calls[0][0]).toEqual([
      { effort: effort("distance", 1200), date: "2026-12-29" }, { effort: effort("temps", 360), date: "2026-12-30" }, { effort: effort("temps", 720), date: "2027-01-02" },
    ]);
  });
  it("garde entre 3 et 6 efforts", () => {
    open();
    expect(screen.getByLabelText("Retirer le test 1")).toBeDisabled();
    const add = screen.getByRole("button", { name: "Ajouter un effort" });
    for (let i = 0; i < 3; i++) fireEvent.click(add);
    expect(add).toBeDisabled();
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    fireEvent.click(screen.getByLabelText("Retirer le test 6"));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });
  it("la proposition à la distance garde le premier jour choisi", () => {
    open();
    fireEvent.change(screen.getByLabelText("Premier test le"), { target: { value: "2027-01-04" } });
    fireEvent.click(screen.getByRole("button", { name: "1 000 / 2 000 / 3 000 m" }));
    fireEvent.click(screen.getByRole("button", { name: "Programmer 3 tests" }));
    expect(mutation.mutate.mock.calls[0][0].map((x: { date: string }) => x.date)).toEqual(["2027-01-04", "2027-01-06", "2027-01-08"]);
  });
});
