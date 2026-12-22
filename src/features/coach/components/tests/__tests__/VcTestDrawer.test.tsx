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
vi.mock("@/features/shared/hooks/hyrox/useHyroxTests", () => ({ useScheduleTestWeek: () => mutation }));
vi.mock("@/features/shared/hooks/tests/useTestDefinitions", () => ({ useTestDefinitions: () => ({ data: defs, isLoading: false }) }));
vi.mock("@/features/shared/hooks/tests/useAthleteTests", () => ({ useAthleteTestSessions: () => ({ data: sessions }) }));
vi.mock("@shared/domain/dates", async (o) => ({ ...(await o<typeof import("@shared/domain/dates")>()), localIsoDay: () => "2026-12-22" }));

import { VcTestDrawer } from "../VcTestDrawer";

const open = () => render(<VcTestDrawer open mode="vc" athleteId="a" coachId="c" onClose={() => {}} />);
beforeEach(() => mutation.mutate.mockReset());

describe("Programmer un test VC", () => {
  it("pose les efforts proposés, sauf celui déjà au calendrier ce jour-là", () => {
    open();
    expect(screen.getByText(/Déjà dans le calendrier/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Programmer 2 tests" }));
    expect(mutation.mutate).toHaveBeenCalledWith(
      [{ name: "Course 3 min", date: "2026-12-29" }, { name: "Course 12 min", date: "2027-01-02" }], expect.anything(),
    );
  });
  it("passe à la distance et change une date", () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "À la distance" }));
    fireEvent.change(screen.getByLabelText("Date du test 1"), { target: { value: "2026-12-28" } });
    fireEvent.click(screen.getByRole("button", { name: "Programmer 3 tests" }));
    expect(mutation.mutate.mock.calls[0][0]).toEqual([
      { name: "Course 1 000 m", date: "2026-12-28" }, { name: "Course 2 000 m", date: "2026-12-31" }, { name: "Course 3 000 m", date: "2027-01-02" },
    ]);
  });
});
