import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { computeRunningVolume, iso, mondayOf } from "@/lib/runningVolume";
import { RunningVolumeCard } from "../RunningVolumeCard";

const monday = iso(mondayOf(new Date()));

describe("RunningVolumeCard · prévisionnel", () => {
  it("affiche « / ≈ X km prévus » (part estimée) et les séances sans allure de la semaine choisie", () => {
    render(
      <MemoryRouter>
        <RunningVolumeCard
          volume={computeRunningVolume([])}
          planned={[
            { id: "a", day: monday, km: 12.4, estimatedKm: 2.5, complete: true },
            { id: "b", day: monday, km: 0, estimatedKm: 0, complete: false },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("running-week-planned").textContent).toBe("/ ≈ 12,4 km prévus");
    expect(screen.getByText("dont 1 séance sans allure")).toBeTruthy();
  });

  it("sans séance de course prévue : rien d'ajouté", () => {
    render(
      <MemoryRouter>
        <RunningVolumeCard volume={computeRunningVolume([{ date: monday, km: 5 }])} />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId("running-week-planned")).toBeNull();
  });
});
