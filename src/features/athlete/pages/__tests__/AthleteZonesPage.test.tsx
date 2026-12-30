import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AthleteZonesPage from "../AthleteZonesPage";

let bounds: number[] = [];
vi.mock("@/features/shared/context/AthleteContext", () => ({ useAthleteContext: () => ({ athleteId: "a" }) }));
vi.mock("@/features/shared/hooks/useCoCoach", () => ({ useAthleteCoaches: () => ({ data: undefined }) }));
vi.mock("@/features/shared/hooks/useZoneModels", () => ({
  useZoneModels: () => ({ data: [], isLoading: false }),
  useZoneBoundsAt: () => ({ data: { modelId: "m", kind: "custom", bounds } }),
}));
vi.mock("@/features/shared/hooks/useReferences", () => ({ useActiveReferences: () => ({ data: {} }) }));
vi.mock("@/features/athlete/hooks/useRestingHr", () => ({ useRestingHr: () => ({ data: null }) }));
vi.mock("@/features/shared/hooks/useAthletePaceRefs", () => ({ useAthletePaceRefs: () => ({ data: { VMA: 18, VC: 15 } }) }));

const show = (b: number[]) => { bounds = b; render(<MemoryRouter><AthleteZonesPage /></MemoryRouter>); };

describe("Mes seuils et mes zones", () => {
  it("6 zones : Z4a, Z4b, allure de chaque zone, et le sprint sans bpm", () => {
    show([130, 144, 160, 174, 190]);
    for (const t of ["6 zones", "Z4a", "Z4b", "Z5", "Z6", "Sprint"]) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByText("4:46–5:20 /km")).toBeTruthy();
    expect(screen.getByText("3:20 et plus vite /km")).toBeTruthy();
  });

  it("ancien 7 zones : toujours lisible, sans allure inventée", () => {
    show([132, 146, 160, 170, 180, 188]);
    expect(screen.getByText("Personnalisé")).toBeTruthy();
    expect(screen.getByText("Z7")).toBeTruthy();
    expect(screen.queryByText("Sprint")).toBeNull();
  });
});
