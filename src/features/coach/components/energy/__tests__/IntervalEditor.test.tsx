import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import IntervalEditor from "../IntervalEditor";
import type { EnergyInterval } from "@/types/energy";
import { withEstimatedVc } from "@shared/domain/vcEstimate";

// Athlète sans VC : VMA 17 km/h seulement, la VC est estimée (17 × 0,85 = 14,45 km/h).
vi.mock("@/features/shared/hooks/useAthletePaceRefs", () => ({
  useAthletePaceRefs: (aid?: string) => ({ data: aid ? withEstimatedVc({ VMA: 17 }) : undefined, isLoading: false }),
}));

const paceWork = (unit: "min_per_km" | "kmh"): EnergyInterval => ({
  type: "interval", id: "w", role: "work", duration: { kind: "distance", value: 100 },
  target: { kind: "pace", unit, min_s_per_unit: 255, max_s_per_unit: 265 },
});
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => {
  fireEvent.change(input(label), { target: { value } });
  fireEvent.blur(input(label));
};

function edit(interval: EnergyInterval) {
  const onSave = vi.fn();
  render(<IntervalEditor open onOpenChange={() => {}} interval={interval} onSave={onSave} />);
  return onSave;
}

describe("éditeur détaillé : allures", () => {
  it("l'allure se tape librement (plus de reformatage à chaque frappe)", () => {
    const onSave = edit(paceWork("min_per_km"));
    expect(input("Allure 1").value).toBe("4:15");
    fireEvent.change(input("Allure 1"), { target: { value: "4:" } });
    expect(input("Allure 1").value).toBe("4:");
    type("Allure 1", "4:10");
    fireEvent.click(screen.getByRole("button", { name: "Valider" }));
    expect(onSave.mock.calls[0][0].target).toMatchObject({ min_s_per_unit: 250, max_s_per_unit: 265 });
  });

  it("bornes à l'envers remises dans l'ordre à l'enregistrement", () => {
    const onSave = edit(paceWork("min_per_km"));
    type("Allure 1", "4'40");
    fireEvent.click(screen.getByRole("button", { name: "Valider" }));
    expect(onSave.mock.calls[0][0].target).toMatchObject({ min_s_per_unit: 265, max_s_per_unit: 280 });
  });

  it("km/h : la vitesse tapée est convertie en secondes par km", () => {
    const onSave = edit(paceWork("kmh"));
    expect(input("Vitesse 1").value).toBe("14,1");
    type("Vitesse 1", "15");
    type("Vitesse 2", "16");
    fireEvent.click(screen.getByRole("button", { name: "Valider" }));
    expect(onSave.mock.calls[0][0].target).toMatchObject({ unit: "kmh", min_s_per_unit: 225, max_s_per_unit: 240 });
  });
});

describe("éditeur détaillé : cible en % VC", () => {
  const pctVc: EnergyInterval = {
    type: "interval", id: "w", role: "work", duration: { kind: "distance", value: 1000 },
    target: { kind: "pace_test_pct", test_metric: "VC", min: 100, max: 100 },
  };

  it("athlète sans VC : allure affichée et marquée comme estimée", () => {
    render(<IntervalEditor open onOpenChange={() => {}} interval={pctVc} onSave={() => {}} athleteId="a1" />);
    expect(screen.getByText(/VC estimée depuis la VMA/)).toBeTruthy();
    expect(screen.getAllByText(/4'09/).length).toBeGreaterThan(0);
  });

  it("séance de banque (sans athlète) : pas d'allure", () => {
    render(<IntervalEditor open onOpenChange={() => {}} interval={pctVc} onSave={() => {}} />);
    expect(screen.queryByText(/estimée/)).toBeNull();
  });
});
