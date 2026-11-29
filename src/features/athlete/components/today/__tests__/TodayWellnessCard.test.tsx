// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TodayWellnessCard } from "../TodayWellnessCard";
import type { WellnessData } from "@/features/shared/types/athlete";

const readiness = { score: 72, color: "#66F03C", label: "Prête" } as never;

describe("TodayWellnessCard", () => {
  it("dépliant : 5 notes puis envie, douleur, malade et zones", () => {
    const wellness = { fatigue: 4, sommeil: 3, stress: 4, energie: 4, doms: 2, envie: 5, pain: 4, sick: true, domsLevels: { quadriceps: 2 } } as unknown as WellnessData;
    render(<MemoryRouter><TodayWellnessCard readiness={readiness} wellness={wellness} /></MemoryRouter>);
    expect(screen.queryByText("Envie 5/5")).toBeNull();
    fireEvent.click(screen.getByText("Voir le détail"));
    expect(screen.getByText("Envie 5/5")).toBeTruthy();
    expect(screen.getByText("Douleur 4/10")).toBeTruthy();
    expect(screen.getByText("Malade")).toBeTruthy();
    expect(screen.getByText("Quadriceps")).toBeTruthy();
  });

  it("sans les nouveaux champs : pas de ligne en plus", () => {
    const wellness = { fatigue: 4, sommeil: 3, stress: 4, energie: 4, doms: 2 } as unknown as WellnessData;
    render(<MemoryRouter><TodayWellnessCard readiness={readiness} wellness={wellness} /></MemoryRouter>);
    fireEvent.click(screen.getByText("Voir le détail"));
    expect(screen.queryByText(/Envie|Douleur|Malade/)).toBeNull();
  });

  it("le feu est le verdict ; la note /100 reste en détail, sans conseil contradictoire", () => {
    const wellness = { fatigue: 3, sommeil: 3, stress: 3, energie: 3, doms: 3 } as unknown as WellnessData;
    const light = { light: "green", sentence: "Aucun signal ce matin." } as never;
    render(<MemoryRouter><TodayWellnessCard readiness={{ score: 60, color: "#f00", label: "Modéré" } as never} wellness={wellness} light={light} /></MemoryRouter>);
    expect(screen.getByText("Feu vert")).toBeTruthy();
    expect(screen.getByText("Aucun signal ce matin.")).toBeTruthy();
    expect(screen.getByText("Ressenti 60 / 100 · Modéré")).toBeTruthy();
    expect(screen.queryByText(/Réduire le volume/)).toBeNull();
  });
});
