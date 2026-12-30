import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { EnergyBlockCards } from "../EnergyBlockCards";
import type { EnergyGroup, EnergyInterval } from "@/types/energy";

// Références de l'athlète de la séance : VMA 18 km/h, VC 15 km/h.
vi.mock("@/features/shared/hooks/useAthletePaceRefs", () => ({
  useAthletePaceRefs: (aid?: string) => ({ data: aid ? { VMA: 18, VC: 15 } : undefined, isLoading: false }),
}));
// Modèle 6 zones, FC max 200.
vi.mock("@/features/shared/hooks/useZoneModels", () => ({
  useZoneBoundsAt: (aid?: string) => ({ data: aid ? { modelId: "m", kind: "custom", bounds: [130, 144, 160, 174, 190] } : null }),
}));

// Carte « intervalles » : 3 × 100 m à 4'15-4'25 /km, récup 2 min (capture d'Hugo du 2026-11-15).
const start = {
  type: "group", id: "__root__", role: "open", repeat: 1,
  children: [{
    type: "group", id: "g1", role: "open", repeat: 3,
    children: [{
      type: "interval", id: "w", role: "work", duration: { kind: "distance", value: 100 },
      target: { kind: "pace", unit: "min_per_km", min_s_per_unit: 255, max_s_per_unit: 265 },
    }],
    rest_between: { type: "interval", id: "r", role: "recovery", duration: { kind: "time", value: 120 }, target: { kind: "hr_zone", zone: 1 } },
  }],
} as unknown as EnergyGroup;

let current: EnergyGroup = start;
function Host({ athleteId }: { athleteId?: string }) {
  const [root, setRoot] = useState(start);
  current = root;
  return <EnergyBlockCards root={root} onChange={setRoot} athleteId={athleteId} />;
}
const group = () => current.children[0] as EnergyGroup;
const target = () => (group().children[0] as EnergyInterval).target;
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => {
  fireEvent.change(input(label), { target: { value } });
  fireEvent.blur(input(label));
};

function open(athleteId?: string) {
  render(<Host athleteId={athleteId} />);
  fireEvent.click(screen.getByLabelText("Déplier"));
}

describe("cartes de blocs : saisie des allures", () => {
  it("l'allure basse se modifie, quelle que soit l'écriture", () => {
    open();
    type("Allure basse", "4.10");
    expect(target()).toMatchObject({ min_s_per_unit: 250, max_s_per_unit: 265 });
    expect(input("Allure basse").value).toBe("4'10");
    type("Allure basse", "4'05''");
    expect(target()).toMatchObject({ min_s_per_unit: 245, max_s_per_unit: 265 });
  });

  it("bornes tapées à l'envers : remises dans l'ordre", () => {
    open();
    type("Allure basse", "4'40");
    expect(target()).toMatchObject({ min_s_per_unit: 265, max_s_per_unit: 280 });
    expect(input("Allure basse").value).toBe("4'25");
    expect(input("Allure haute").value).toBe("4'40");
  });

  it("saisie illisible : le champ passe en rouge et garde le texte, rien n'est enregistré", () => {
    open();
    type("Allure haute", "4h25");
    expect(input("Allure haute").getAttribute("aria-invalid")).toBe("true");
    expect(input("Allure haute").value).toBe("4h25");
    expect(target()).toMatchObject({ min_s_per_unit: 255, max_s_per_unit: 265 });
    fireEvent.keyDown(input("Allure haute"), { key: "Escape" });
    expect(input("Allure haute").value).toBe("4'25");
  });

  it("répétitions : champ vidé puis retapé, jamais 0 ni 1 par erreur", () => {
    open();
    fireEvent.change(input("Répétitions"), { target: { value: "" } });
    expect(group().repeat).toBe(3);
    type("Répétitions", "8");
    expect(group().repeat).toBe(8);
    type("Répétitions", "0");
    expect(group().repeat).toBe(8);
  });
});

describe("cartes de blocs : % VMA/VC et zone d'allure", () => {
  it("« % VMA/VC » : fourchette et référence, allure de l'athlète affichée", () => {
    open("ath");
    fireEvent.click(screen.getByRole("radio", { name: "% VMA/VC" }));
    expect(target()).toEqual({ kind: "pace_test_pct", test_metric: "VMA", min: 90, max: 95 });
    fireEvent.change(screen.getByLabelText("Vitesse de référence"), { target: { value: "VC" } });
    expect(target()).toMatchObject({ test_metric: "VC" });
    type("Pourcentage haut", "105");
    expect(target()).toMatchObject({ min: 90, max: 105 });
    // 90–105 % de 15 km/h → 3:49–4:27 /km
    expect(screen.getByText(/Pour l.athlète/).textContent).toContain("3:49–4:27 /km");
  });

  it("« Zone allure » : SV2 par défaut, allure de l'athlète ; en banque, la règle", () => {
    open("ath");
    fireEvent.click(screen.getByRole("radio", { name: "Zone allure" }));
    expect(target()).toEqual({ kind: "pace_zone", zone: "sv2" });
    // SV2 = 98–102 % de la VC 15 km/h → 3:55–4:05 /km
    expect(screen.getByText(/Pour l.athlète/).textContent).toContain("3:55–4:05 /km");
    fireEvent.change(screen.getByLabelText("Zone d'allure"), { target: { value: "vo2max" } });
    expect(target()).toEqual({ kind: "pace_zone", zone: "vo2max" });
  });

  it("séance de banque (sans athlète) : allure propre à chaque athlète", () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Zone allure" }));
    expect(screen.getByText(/Allure propre à chaque athlète \(SV2\)/)).toBeTruthy();
  });
});
